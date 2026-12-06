from datetime import date
from typing import Optional, List, Dict, Set
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlmodel import Session, select

from backend.database import get_session
from backend.models import (
    Item,
    ListItem,
    ShoppingList,
    PriceHistoryPoint,
    PriceHistorySummary,
    PriceHistoryResponse,
    StorePriceStats,
    StoreComparisonItem,
    StoreComparisonSummary,
    MonthlySpendItem,
    get_normalized_unit_label,
)

router = APIRouter(prefix="/analytics", tags=["analytics"])


def subtract_months(d: date, months: int) -> date:
    """Subtract calendar months from a date without external dependencies."""
    year = d.year
    month = d.month - months
    while month <= 0:
        month += 12
        year -= 1
    is_leap = year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)
    days_in_month = [31, 29 if is_leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
    return date(year, month, min(d.day, days_in_month))


def compute_store_comparisons(
    session: Session,
    generic_name: Optional[str] = None,
    generic_names: Optional[Set[str]] = None,
) -> List[StoreComparisonItem]:
    """
    Computes average and latest unit_price per store for generic products
    purchased across 2 or more distinct stores on completed trips.
    """
    query = (
        select(
            Item.generic_name,
            Item.name,
            Item.default_unit,
            ListItem.unit,
            ListItem.unit_price,
            ShoppingList.store_name,
            ShoppingList.trip_date,
        )
        .join(Item, ListItem.item_id == Item.id)
        .join(ShoppingList, ListItem.list_id == ShoppingList.id)
        .where(ShoppingList.status == "completed")
        .where(ListItem.unit_price.is_not(None))
    )

    if generic_name is not None and generic_name.strip():
        target = generic_name.strip().lower()
        query = query.where(
            func.lower(func.coalesce(func.nullif(Item.generic_name, ""), Item.name)) == target
        )
    elif generic_names is not None:
        if not generic_names:
            return []
        targets = [g.strip().lower() for g in generic_names if g.strip()]
        if not targets:
            return []
        query = query.where(
            func.lower(func.coalesce(func.nullif(Item.generic_name, ""), Item.name)).in_(targets)
        )

    query = query.order_by(ShoppingList.trip_date.asc(), ShoppingList.id.asc(), ListItem.id.asc())
    rows = session.exec(query).all()

    grouped: Dict[str, dict] = {}
    for row in rows:
        g_name = (row.generic_name or row.name or "").strip()
        if not g_name:
            continue
        g_key = g_name.lower()
        store = (row.store_name or "Other").strip()

        if g_key not in grouped:
            grouped[g_key] = {
                "generic_name": g_name,
                "unit": row.unit or row.default_unit,
                "stores": {},
            }

        store_bucket = grouped[g_key]["stores"].setdefault(
            store,
            {
                "prices": [],
                "latest_unit_price": row.unit_price,
                "last_bought_date": row.trip_date,
            },
        )
        store_bucket["prices"].append(float(row.unit_price))
        store_bucket["latest_unit_price"] = float(row.unit_price)
        store_bucket["last_bought_date"] = row.trip_date

    results: List[StoreComparisonItem] = []
    for g_data in grouped.values():
        stores_dict = g_data["stores"]
        if len(stores_dict) < 2:
            continue

        store_stats: List[StorePriceStats] = []
        for s_name, s_info in stores_dict.items():
            prices = s_info["prices"]
            avg_price = round(sum(prices) / len(prices), 2)
            store_stats.append(
                StorePriceStats(
                    store_name=s_name,
                    avg_unit_price=avg_price,
                    latest_unit_price=round(s_info["latest_unit_price"], 2),
                    last_bought_date=s_info["last_bought_date"],
                    purchase_count=len(prices),
                )
            )

        store_stats.sort(key=lambda s: (s.avg_unit_price, s.store_name))
        cheapest = store_stats[0]
        next_cheapest = store_stats[1]
        savings = round(next_cheapest.avg_unit_price - cheapest.avg_unit_price, 2)

        results.append(
            StoreComparisonItem(
                generic_name=g_data["generic_name"],
                normalized_unit=get_normalized_unit_label(g_data["unit"]),
                cheapest_store=cheapest.store_name,
                cheapest_avg_price=cheapest.avg_unit_price,
                savings_per_unit=savings,
                compared_store=next_cheapest.store_name,
                stores=store_stats,
            )
        )

    results.sort(key=lambda r: r.generic_name.lower())
    return results


def get_store_comparison_map(
    session: Session, generic_names: Set[str]
) -> Dict[str, StoreComparisonSummary]:
    """
    Returns a lowercase generic_name -> StoreComparisonSummary map for active trip enrichment.
    """
    comparisons = compute_store_comparisons(session, generic_names=generic_names)
    return {
        c.generic_name.lower(): StoreComparisonSummary(
            cheapest_store=c.cheapest_store,
            cheapest_avg_price=c.cheapest_avg_price,
            savings_per_unit=c.savings_per_unit,
            normalized_unit=c.normalized_unit,
            compared_store=c.compared_store,
        )
        for c in comparisons
    }


@router.get("/price-history", response_model=PriceHistoryResponse)
def get_price_history(
    generic_name: str = Query(..., min_length=1),
    brand: Optional[str] = None,
    months: Optional[int] = None,
    session: Session = Depends(get_session),
):
    target_generic = generic_name.strip().lower()

    base_query = (
        select(
            ShoppingList.trip_date,
            ShoppingList.store_name,
            Item.brand,
            Item.name,
            Item.generic_name,
            Item.default_unit,
            ListItem.needed_qty,
            ListItem.unit,
            ListItem.price_paid,
            ListItem.unit_price,
        )
        .join(Item, ListItem.item_id == Item.id)
        .join(ShoppingList, ListItem.list_id == ShoppingList.id)
        .where(ShoppingList.status == "completed")
        .where(ListItem.unit_price.is_not(None))
        .where(
            func.lower(func.coalesce(func.nullif(Item.generic_name, ""), Item.name)) == target_generic
        )
        .order_by(ShoppingList.trip_date.asc(), ShoppingList.id.asc(), ListItem.id.asc())
    )

    all_rows = session.exec(base_query).all()

    all_brands = sorted({(r.brand or "Unbranded").strip() for r in all_rows})
    cutoff_date: Optional[date] = None
    if months is not None and months > 0:
        cutoff_date = subtract_months(date.today(), months)

    brand_filter = brand.strip().lower() if brand and brand.strip() and brand.strip().lower() != "all" else None

    points: List[PriceHistoryPoint] = []
    display_generic = generic_name.strip()
    raw_unit: Optional[str] = None

    for r in all_rows:
        if r.generic_name:
            display_generic = r.generic_name
        if raw_unit is None:
            raw_unit = r.unit or r.default_unit

        if cutoff_date is not None and r.trip_date < cutoff_date:
            continue

        row_brand = (r.brand or "Unbranded").strip()
        if brand_filter and row_brand.lower() != brand_filter:
            continue

        points.append(
            PriceHistoryPoint(
                trip_date=r.trip_date,
                store_name=(r.store_name or "Other").strip(),
                brand=row_brand,
                item_name=r.name,
                qty=float(r.needed_qty),
                unit=r.unit,
                price_paid=round(float(r.price_paid), 2) if r.price_paid is not None else 0.0,
                unit_price=round(float(r.unit_price), 2),
            )
        )

    if raw_unit is None:
        fallback_item = session.exec(
            select(Item).where(
                func.lower(func.coalesce(func.nullif(Item.generic_name, ""), Item.name)) == target_generic
            )
        ).first()
        if fallback_item:
            display_generic = fallback_item.generic_name or fallback_item.name
            raw_unit = fallback_item.default_unit

    normalized_unit = get_normalized_unit_label(raw_unit or "kg")
    stores = sorted({p.store_name for p in points})

    if points:
        min_pt = min(points, key=lambda p: p.unit_price)
        max_pt = max(points, key=lambda p: p.unit_price)
        avg_price = round(sum(p.unit_price for p in points) / len(points), 2)
        latest_pt = points[-1]
        summary = PriceHistorySummary(
            min_unit_price=min_pt.unit_price,
            min_store=min_pt.store_name,
            min_date=min_pt.trip_date,
            max_unit_price=max_pt.unit_price,
            avg_unit_price=avg_price,
            latest_unit_price=latest_pt.unit_price,
            latest_store=latest_pt.store_name,
        )
    else:
        summary = PriceHistorySummary()

    return PriceHistoryResponse(
        generic_name=display_generic,
        normalized_unit=normalized_unit,
        brands=all_brands,
        stores=stores,
        summary=summary,
        points=points,
    )


@router.get("/store-comparison", response_model=List[StoreComparisonItem])
def get_store_comparison(
    generic_name: Optional[str] = None,
    session: Session = Depends(get_session),
):
    return compute_store_comparisons(session, generic_name=generic_name)


@router.get("/monthly-spend", response_model=List[MonthlySpendItem])
def get_monthly_spend(
    months: int = Query(default=12, ge=1, le=120),
    session: Session = Depends(get_session),
):
    cutoff_date = subtract_months(date.today().replace(day=1), months - 1)

    trips = session.exec(
        select(ShoppingList)
        .where(ShoppingList.status == "completed")
        .where(ShoppingList.trip_date >= cutoff_date)
        .order_by(ShoppingList.trip_date.asc(), ShoppingList.id.asc())
    ).all()

    if not trips:
        return []

    trip_ids_needing_fallback = [t.id for t in trips if t.total_bill_amount is None and t.id is not None]
    fallback_totals: Dict[int, float] = {}
    if trip_ids_needing_fallback:
        li_rows = session.exec(
            select(ListItem.list_id, ListItem.price_paid)
            .where(ListItem.list_id.in_(trip_ids_needing_fallback))
            .where(ListItem.price_paid.is_not(None))
        ).all()
        for list_id, price_paid in li_rows:
            fallback_totals[list_id] = fallback_totals.get(list_id, 0.0) + float(price_paid)

    monthly_buckets: Dict[str, Dict[str, float]] = {}
    for trip in trips:
        month_key = trip.trip_date.strftime("%Y-%m")
        store = (trip.store_name or "Other").strip()
        amount = (
            float(trip.total_bill_amount)
            if trip.total_bill_amount is not None
            else fallback_totals.get(trip.id, 0.0)
        )
        store_map = monthly_buckets.setdefault(month_key, {})
        store_map[store] = round(store_map.get(store, 0.0) + amount, 2)

    result: List[MonthlySpendItem] = []
    for month_key in sorted(monthly_buckets.keys()):
        by_store = monthly_buckets[month_key]
        total = round(sum(by_store.values()), 2)
        result.append(MonthlySpendItem(month=month_key, total=total, by_store=by_store))

    return result
