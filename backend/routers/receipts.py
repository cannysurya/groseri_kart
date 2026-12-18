import json
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Form, status
from sqlmodel import Session, select

from backend.database import get_session, engine
from backend.models import (
    ReceiptAudit,
    ReceiptScanResponse,
    ReceiptConfirmPayload,
    Item,
    ItemAlias,
    ShoppingList,
    ListItem,
    normalize_unit_price,
)
from backend.services.receipt_parser import (
    save_and_preprocess_images,
    parse_receipt_with_gemini,
    detect_duplicates_and_match_aliases,
)

router = APIRouter(prefix="/receipts", tags=["receipts"])

@router.post("/scan", response_model=ReceiptScanResponse)
def scan_receipt(
    files: List[UploadFile] = File(...),
    store_name: Optional[str] = Form(None),
    link_active_trip: bool = Form(False),
    session: Session = Depends(get_session),
):
    """
    1. Preprocesses 1–5 receipt images (Pillow resize to max 1600px width).
    2. Sends them together to Gemini 3.8 Flash for structured line item extraction.
    3. Runs duplicate/anomaly detection and alias matching.
    4. Saves a pending_review receipt_audits row.
    """
    # 1. Save and preprocess images
    saved_paths, image_bytes_list = save_and_preprocess_images(files)

    # 2. Extract structured data with Gemini 3.8 Flash
    extraction_result = parse_receipt_with_gemini(image_bytes_list)

    # If store_name was manually specified, prefer it over OCR
    final_store = (store_name or extraction_result.store_name or "Reliance Smart").strip()
    
    # Parse trip date or default to today
    trip_dt = date.today()
    if extraction_result.trip_date:
        try:
            trip_dt = date.fromisoformat(extraction_result.trip_date)
        except Exception:
            trip_dt = date.today()

    # 3. Check active shopping list if requested
    active_trip_quantities = None
    list_id = None
    if link_active_trip:
        active_trip = session.exec(
            select(ShoppingList).where(ShoppingList.status == "active").order_by(ShoppingList.id.desc())
        ).first()
        if active_trip:
            list_id = active_trip.id
            active_items = session.exec(
                select(ListItem).where(ListItem.list_id == active_trip.id)
            ).all()
            active_trip_quantities = {li.item_id: li.needed_qty for li in active_items}

    # 4. Duplicate & anomaly detection and alias matching
    processed_items, flags = detect_duplicates_and_match_aliases(
        extraction_result.items, session, active_trip_quantities
    )

    # 5. Persist receipt audit record
    audit = ReceiptAudit(
        list_id=list_id,
        store_name=final_store,
        trip_date=trip_dt,
        image_paths=json.dumps(saved_paths),
        raw_extracted_json=extraction_result.model_dump_json(),
        flagged_duplicates=json.dumps([f.model_dump() for f in flags]),
        status="pending_review",
    )
    session.add(audit)
    session.commit()
    session.refresh(audit)

    return ReceiptScanResponse(
        audit_id=audit.id,
        store_name=final_store,
        trip_date=trip_dt.isoformat(),
        total_bill_amount=extraction_result.total_bill_amount,
        items=processed_items,
        flags=flags,
    )


def _process_receipt_audit_bg(
    audit_id: int,
    image_bytes_list: List[bytes],
    store_name: Optional[str],
    link_active_trip: bool,
) -> None:
    """Runs Gemini extraction and duplicate/alias matching in the background."""
    with Session(engine) as session:
        audit = session.get(ReceiptAudit, audit_id)
        if not audit:
            return
        try:
            extraction_result = parse_receipt_with_gemini(image_bytes_list)
            final_store = (store_name or extraction_result.store_name or "Reliance Smart").strip()

            trip_dt = date.today()
            if extraction_result.trip_date:
                try:
                    trip_dt = date.fromisoformat(extraction_result.trip_date)
                except Exception:
                    trip_dt = date.today()

            active_trip_quantities = None
            if link_active_trip and audit.list_id:
                active_items = session.exec(
                    select(ListItem).where(ListItem.list_id == audit.list_id)
                ).all()
                active_trip_quantities = {li.item_id: li.needed_qty for li in active_items}

            processed_items, flags = detect_duplicates_and_match_aliases(
                extraction_result.items, session, active_trip_quantities
            )

            audit.store_name = final_store
            audit.trip_date = trip_dt
            audit.raw_extracted_json = json.dumps({
                "store_name": final_store,
                "trip_date": trip_dt.isoformat(),
                "total_bill_amount": extraction_result.total_bill_amount,
                "items": [item.model_dump() for item in processed_items],
            })
            audit.flagged_duplicates = json.dumps([f.model_dump() for f in flags])
            audit.status = "pending_review"
            session.add(audit)
            session.commit()
        except HTTPException as exc:
            audit.status = "failed"
            audit.raw_extracted_json = json.dumps({"error": exc.detail})
            session.add(audit)
            session.commit()
        except Exception as exc:
            audit.status = "failed"
            audit.raw_extracted_json = json.dumps({"error": f"AI receipt parsing failed: {str(exc)}"})
            session.add(audit)
            session.commit()


@router.post("/scan/start")
def start_receipt_scan(
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(...),
    store_name: Optional[str] = Form(None),
    link_active_trip: bool = Form(False),
    session: Session = Depends(get_session),
):
    """
    Preprocesses uploaded receipt photos, creates a processing ReceiptAudit record,
    and runs Gemini extraction asynchronously so reverse proxies never 504-timeout.
    """
    saved_paths, image_bytes_list = save_and_preprocess_images(files)

    list_id = None
    if link_active_trip:
        active_trip = session.exec(
            select(ShoppingList).where(ShoppingList.status == "active").order_by(ShoppingList.id.desc())
        ).first()
        if active_trip:
            list_id = active_trip.id

    audit = ReceiptAudit(
        list_id=list_id,
        store_name=(store_name or "Reliance Smart").strip(),
        trip_date=date.today(),
        image_paths=json.dumps(saved_paths),
        raw_extracted_json="{}",
        flagged_duplicates="[]",
        status="processing",
    )
    session.add(audit)
    session.commit()
    session.refresh(audit)

    background_tasks.add_task(
        _process_receipt_audit_bg,
        audit.id,
        image_bytes_list,
        store_name,
        link_active_trip,
    )
    return {"audit_id": audit.id, "status": "processing"}


@router.get("/{audit_id}/status")
def get_receipt_scan_status(audit_id: int, session: Session = Depends(get_session)):
    audit = session.get(ReceiptAudit, audit_id)
    if not audit:
        raise HTTPException(status_code=404, detail="Receipt audit record not found")

    if audit.status == "processing":
        return {"audit_id": audit.id, "status": "processing"}

    raw_data = json.loads(audit.raw_extracted_json) if audit.raw_extracted_json else {}
    if audit.status == "failed":
        return {
            "audit_id": audit.id,
            "status": "failed",
            "error": raw_data.get("error", "Receipt scan failed"),
        }

    flags = json.loads(audit.flagged_duplicates) if audit.flagged_duplicates else []
    result = ReceiptScanResponse(
        audit_id=audit.id,
        store_name=audit.store_name,
        trip_date=audit.trip_date.isoformat() if audit.trip_date else date.today().isoformat(),
        total_bill_amount=raw_data.get("total_bill_amount"),
        items=raw_data.get("items", []),
        flags=flags,
    )
    return {
        "audit_id": audit.id,
        "status": audit.status,
        "result": result.model_dump(),
    }

@router.post("/{audit_id}/confirm")
def confirm_receipt(
    audit_id: int,
    payload: ReceiptConfirmPayload,
    session: Session = Depends(get_session),
):
    """
    User-reviewed confirmation:
    - Auto-creates/matches items and registers item_aliases.
    - Computes normalized unit prices.
    - Archives shopping list and writes list_items.
    - Marks receipt audit as confirmed.
    """
    audit = session.get(ReceiptAudit, audit_id)
    if not audit:
        raise HTTPException(status_code=404, detail="Receipt audit record not found")

    store_name = (payload.store_name or audit.store_name or "Reliance Smart").strip()
    trip_date = payload.trip_date or audit.trip_date or date.today()

    # 1. Process items and update master catalog & aliases
    confirmed_line_items = []

    for item_data in payload.items:
        item_id = item_data.matched_item_id

        # If item is not yet matched to an existing SKU
        if not item_id:
            brand = item_data.brand.strip() if item_data.brand else "Unbranded"
            generic = item_data.generic_name.strip()
            
            # Construct SKU name
            sku_name = f"{brand} {generic}" if brand and brand != "Unbranded" else generic

            # Check if an item with this exact name already exists
            existing_item = session.exec(select(Item).where(Item.name == sku_name)).first()
            if existing_item:
                item_id = existing_item.id
                existing_item.last_store = store_name
                session.add(existing_item)
            else:
                new_item = Item(
                    name=sku_name,
                    generic_name=generic,
                    brand=brand,
                    category=item_data.category.strip() or "Pulses & Grains",
                    kitchen_zone=item_data.kitchen_zone.strip() or "Pantry",
                    default_unit=item_data.unit.strip() or "kg",
                    is_staple=True,
                    last_store=store_name,
                )
                session.add(new_item)
                session.commit()
                session.refresh(new_item)
                item_id = new_item.id
        else:
            # Update last_store on existing item
            existing = session.get(Item, item_id)
            if existing:
                existing.last_store = store_name
                session.add(existing)

        # Register alias if not already present
        raw_name = item_data.raw_receipt_name.strip()
        existing_alias = session.exec(
            select(ItemAlias).where(ItemAlias.raw_receipt_name == raw_name)
        ).first()
        if not existing_alias:
            alias = ItemAlias(item_id=item_id, raw_receipt_name=raw_name)
            session.add(alias)

        # Calculate normalized unit price
        unit_price = normalize_unit_price(item_data.net_price, item_data.qty, item_data.unit)

        confirmed_line_items.append({
            "item_id": item_id,
            "needed_qty": item_data.qty,
            "unit": item_data.unit,
            "price_paid": item_data.net_price,
            "unit_price": unit_price,
        })

    session.commit()

    # 2. Trip record creation or completion
    total_bill = payload.total_bill_amount
    if total_bill is None or total_bill <= 0:
        total_bill = sum(i["price_paid"] for i in confirmed_line_items)

    trip_id = None
    if audit.list_id:
        active_trip = session.get(ShoppingList, audit.list_id)
        if active_trip and active_trip.status == "active":
            active_trip.status = "completed"
            active_trip.store_name = store_name
            active_trip.trip_date = trip_date
            active_trip.total_bill_amount = round(total_bill, 2)
            session.add(active_trip)
            session.commit()
            trip_id = active_trip.id

            # Clear any placeholder items from this active trip and populate from receipt
            existing_li = session.exec(select(ListItem).where(ListItem.list_id == trip_id)).all()
            for li in existing_li:
                session.delete(li)
            session.commit()

            # Create fresh active trip for next month
            new_trip = ShoppingList(
                store_name="Reliance Smart",
                trip_date=date.today(),
                status="active"
            )
            session.add(new_trip)
            session.commit()

    if not trip_id:
        # Create a new completed trip directly from receipt
        trip = ShoppingList(
            store_name=store_name,
            trip_date=trip_date,
            status="completed",
            total_bill_amount=round(total_bill, 2),
        )
        session.add(trip)
        session.commit()
        session.refresh(trip)
        trip_id = trip.id

    # Insert confirmed items into list_items
    for line in confirmed_line_items:
        li = ListItem(
            list_id=trip_id,
            item_id=line["item_id"],
            needed_qty=line["needed_qty"],
            unit=line["unit"],
            is_checked_in_cart=True,
            price_paid=line["price_paid"],
            unit_price=line["unit_price"],
        )
        session.add(li)

    # 3. Mark audit confirmed
    audit.status = "confirmed"
    session.add(audit)
    session.commit()

    return {
        "message": "Receipt audit confirmed and catalog updated",
        "audit_id": audit.id,
        "trip_id": trip_id,
        "items_count": len(confirmed_line_items),
        "total_bill_amount": round(total_bill, 2),
    }

@router.get("/{audit_id}")
def get_audit(audit_id: int, session: Session = Depends(get_session)):
    audit = session.get(ReceiptAudit, audit_id)
    if not audit:
        raise HTTPException(status_code=404, detail="Receipt audit record not found")
    return {
        "id": audit.id,
        "list_id": audit.list_id,
        "store_name": audit.store_name,
        "trip_date": audit.trip_date,
        "status": audit.status,
        "raw_extracted": json.loads(audit.raw_extracted_json) if audit.raw_extracted_json else {},
        "flags": json.loads(audit.flagged_duplicates) if audit.flagged_duplicates else [],
        "created_at": audit.created_at,
    }
