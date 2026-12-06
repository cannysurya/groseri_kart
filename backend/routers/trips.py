from datetime import date
from typing import Optional, List, Dict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from backend.database import get_session
from backend.models import (
    Item,
    ListItem,
    ListItemCreate,
    ListItemUpdate,
    ListItemRead,
    BrandPriceInfo,
    StoreComparisonSummary,
    ShoppingList,
    ShoppingListUpdate,
    ShoppingListComplete,
    ShoppingListRead,
    ShoppingListSummary,
    normalize_unit_price,
)
from backend.routers.items import get_last_price_map
from backend.routers.analytics import get_store_comparison_map

router = APIRouter(prefix="/trips", tags=["trips"])

def get_or_create_active_trip(session: Session) -> ShoppingList:
    trip = session.exec(
        select(ShoppingList).where(ShoppingList.status == "active").order_by(ShoppingList.id.desc())
    ).first()
    if not trip:
        trip = ShoppingList(
            store_name="Reliance Smart",
            trip_date=date.today(),
            status="active"
        )
        session.add(trip)
        session.commit()
        session.refresh(trip)
    return trip

def build_brand_price_history(item: Item, price_map: Dict[int, dict], session: Session) -> List[BrandPriceInfo]:
    generic = (item.generic_name or item.name).strip()
    if not generic:
        return []
    
    similar_items = session.exec(select(Item).where(Item.generic_name == generic)).all()
    history_list: List[BrandPriceInfo] = []

    for other in similar_items:
        h = price_map.get(other.id, {})
        u_price = h.get("last_unit_price")
        if u_price is not None:
            history_list.append(
                BrandPriceInfo(
                    brand=other.brand or "Unbranded",
                    item_name=other.name,
                    last_store=h.get("last_store") or other.last_store,
                    last_unit_price=u_price,
                    last_paid_price=h.get("last_paid_price"),
                    last_trip_date=h.get("last_trip_date"),
                    unit=other.default_unit,
                )
            )
    return history_list

def build_list_item_read(
    li: ListItem,
    item: Item,
    price_map: Dict[int, dict],
    session: Session,
    store_comparison_map: Optional[Dict[str, StoreComparisonSummary]] = None,
) -> ListItemRead:
    history = price_map.get(item.id, {})
    brand_history = build_brand_price_history(item, price_map, session)
    generic_display = item.generic_name or item.name
    if store_comparison_map is None:
        store_comparison_map = get_store_comparison_map(session, {generic_display})
    store_comp = store_comparison_map.get(generic_display.strip().lower())
    return ListItemRead(
        id=li.id,
        list_id=li.list_id,
        item_id=li.item_id,
        needed_qty=li.needed_qty,
        unit=li.unit,
        is_checked_in_cart=li.is_checked_in_cart,
        price_paid=li.price_paid,
        unit_price=li.unit_price,
        item_name=item.name,
        generic_name=generic_display,
        brand=item.brand or "Unbranded",
        category=item.category,
        kitchen_zone=item.kitchen_zone,
        default_unit=item.default_unit,
        is_staple=item.is_staple,
        last_paid_price=history.get("last_paid_price"),
        last_unit_price=history.get("last_unit_price"),
        last_store=history.get("last_store") or item.last_store,
        last_trip_date=history.get("last_trip_date"),
        brand_price_history=brand_history,
        store_comparison=store_comp,
    )

def build_trip_response(trip: ShoppingList, session: Session) -> ShoppingListRead:
    list_items = session.exec(
        select(ListItem).where(ListItem.list_id == trip.id).order_by(ListItem.id.asc())
    ).all()

    price_map = get_last_price_map(session)

    items_by_id: Dict[int, Item] = {}
    generic_names: set[str] = set()
    for li in list_items:
        item = session.get(Item, li.item_id)
        if item:
            items_by_id[li.item_id] = item
            generic_names.add((item.generic_name or item.name).strip())

    store_comparison_map = get_store_comparison_map(session, generic_names) if generic_names else {}

    enriched_items: list[ListItemRead] = []
    for li in list_items:
        item = items_by_id.get(li.item_id)
        if not item:
            continue
        enriched_items.append(build_list_item_read(li, item, price_map, session, store_comparison_map))

    return ShoppingListRead(
        id=trip.id,
        store_name=trip.store_name,
        trip_date=trip.trip_date,
        status=trip.status,
        total_bill_amount=trip.total_bill_amount,
        created_at=trip.created_at,
        items=enriched_items,
    )

@router.get("/active", response_model=ShoppingListRead)
def get_active_trip(session: Session = Depends(get_session)):
    trip = get_or_create_active_trip(session)
    return build_trip_response(trip, session)

@router.put("/active", response_model=ShoppingListRead)
def update_active_trip(payload: ShoppingListUpdate, session: Session = Depends(get_session)):
    trip = get_or_create_active_trip(session)
    if payload.store_name is not None:
        trip.store_name = payload.store_name.strip()
    if payload.trip_date is not None:
        trip.trip_date = payload.trip_date
    session.add(trip)
    session.commit()
    session.refresh(trip)
    return build_trip_response(trip, session)

@router.post("/active/items", response_model=ListItemRead)
def add_or_update_active_item(payload: ListItemCreate, session: Session = Depends(get_session)):
    trip = get_or_create_active_trip(session)
    item = session.get(Item, payload.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Master item not found")

    unit = (payload.unit or item.default_unit).strip()

    # Check if item already exists in active trip
    existing = session.exec(
        select(ListItem).where(ListItem.list_id == trip.id, ListItem.item_id == payload.item_id)
    ).first()

    if existing:
        existing.needed_qty = payload.needed_qty
        existing.unit = unit
        if existing.price_paid is not None:
            existing.unit_price = normalize_unit_price(existing.price_paid, existing.needed_qty, existing.unit)
        session.add(existing)
        session.commit()
        session.refresh(existing)
        list_item = existing
    else:
        list_item = ListItem(
            list_id=trip.id,
            item_id=payload.item_id,
            needed_qty=payload.needed_qty,
            unit=unit,
            is_checked_in_cart=False,
            price_paid=None,
            unit_price=None,
        )
        session.add(list_item)
        session.commit()
        session.refresh(list_item)

    price_map = get_last_price_map(session)
    return build_list_item_read(list_item, item, price_map, session)

@router.patch("/active/items/{list_item_id}", response_model=ListItemRead)
def patch_active_item(list_item_id: int, payload: ListItemUpdate, session: Session = Depends(get_session)):
    trip = get_or_create_active_trip(session)
    list_item = session.get(ListItem, list_item_id)
    if not list_item or list_item.list_id != trip.id:
        raise HTTPException(status_code=404, detail="Item not found in active shopping list")

    if payload.is_checked_in_cart is not None:
        list_item.is_checked_in_cart = payload.is_checked_in_cart
    if payload.needed_qty is not None:
        list_item.needed_qty = payload.needed_qty
    if payload.unit is not None:
        list_item.unit = payload.unit.strip()
    if payload.price_paid is not None:
        list_item.price_paid = payload.price_paid

    # Auto-recalculate unit_price if price_paid exists
    if list_item.price_paid is not None:
        list_item.unit_price = normalize_unit_price(
            list_item.price_paid, list_item.needed_qty, list_item.unit
        )

    session.add(list_item)
    session.commit()
    session.refresh(list_item)

    item = session.get(Item, list_item.item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    price_map = get_last_price_map(session)
    return build_list_item_read(list_item, item, price_map, session)

@router.delete("/active/items/{list_item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_active_item(list_item_id: int, session: Session = Depends(get_session)):
    trip = get_or_create_active_trip(session)
    list_item = session.get(ListItem, list_item_id)
    if not list_item or list_item.list_id != trip.id:
        raise HTTPException(status_code=404, detail="Item not found in active shopping list")

    session.delete(list_item)
    session.commit()
    return None

@router.post("/active/complete")
def complete_active_trip(payload: ShoppingListComplete, session: Session = Depends(get_session)):
    trip = get_or_create_active_trip(session)

    # Calculate total bill if not explicitly passed
    if payload.total_bill_amount is not None:
        trip.total_bill_amount = round(payload.total_bill_amount, 2)
    else:
        items = session.exec(select(ListItem).where(ListItem.list_id == trip.id)).all()
        calculated_total = sum(i.price_paid for i in items if i.price_paid is not None)
        trip.total_bill_amount = round(calculated_total, 2) if calculated_total > 0 else 0.0

    trip.status = "completed"
    session.add(trip)
    session.commit()
    session.refresh(trip)

    completed_trip_resp = build_trip_response(trip, session)

    # Create fresh active trip for next shopping
    new_active_trip = ShoppingList(
        store_name=trip.store_name or "Reliance Smart",
        trip_date=date.today(),
        status="active"
    )
    session.add(new_active_trip)
    session.commit()
    session.refresh(new_active_trip)

    return {
        "message": "Trip completed successfully",
        "completed_trip": completed_trip_resp,
        "new_active_trip_id": new_active_trip.id
    }

@router.get("/history", response_model=list[ShoppingListSummary])
def list_trip_history(session: Session = Depends(get_session)):
    trips = session.exec(
        select(ShoppingList)
        .where(ShoppingList.status == "completed")
        .order_by(ShoppingList.trip_date.desc(), ShoppingList.id.desc())
    ).all()

    summary_list = []
    for t in trips:
        items = session.exec(select(ListItem).where(ListItem.list_id == t.id)).all()
        item_count = len(items)
        checked_count = sum(1 for i in items if i.is_checked_in_cart)
        summary_list.append(
            ShoppingListSummary(
                id=t.id,
                store_name=t.store_name,
                trip_date=t.trip_date,
                status=t.status,
                total_bill_amount=t.total_bill_amount,
                created_at=t.created_at,
                item_count=item_count,
                checked_count=checked_count,
            )
        )
    return summary_list

@router.get("/{trip_id}", response_model=ShoppingListRead)
def get_trip_details(trip_id: int, session: Session = Depends(get_session)):
    trip = session.get(ShoppingList, trip_id)
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    return build_trip_response(trip, session)
