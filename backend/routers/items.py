from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from backend.database import get_session
from backend.models import (
    Item,
    ItemCreate,
    ItemUpdate,
    ItemRead,
    ListItem,
    ShoppingList,
)

router = APIRouter(prefix="/items", tags=["items"])

def get_last_price_map(session: Session) -> dict[int, dict]:
    """
    Returns a mapping of item_id -> {last_paid_price, last_unit_price, last_store, last_trip_date}
    from the most recent completed trip where price_paid is not null.
    """
    query = (
        select(
            ListItem.item_id,
            ListItem.price_paid,
            ListItem.unit_price,
            ShoppingList.store_name,
            ShoppingList.trip_date,
        )
        .join(ShoppingList, ListItem.list_id == ShoppingList.id)
        .where(ShoppingList.status == "completed")
        .where(ListItem.price_paid.is_not(None))
        .order_by(ShoppingList.trip_date.desc(), ShoppingList.id.desc(), ListItem.id.desc())
    )
    results = session.exec(query).all()
    price_map: dict[int, dict] = {}
    for r in results:
        # First encounter is the latest because of order_by
        if r.item_id not in price_map:
            price_map[r.item_id] = {
                "last_paid_price": r.price_paid,
                "last_unit_price": r.unit_price,
                "last_store": r.store_name,
                "last_trip_date": r.trip_date,
            }
    return price_map

@router.get("", response_model=list[ItemRead])
def list_items(
    generic_name: Optional[str] = None,
    session: Session = Depends(get_session)
):
    query = select(Item)
    if generic_name:
        query = query.where(Item.generic_name == generic_name.strip())
    query = query.order_by(Item.generic_name.asc(), Item.name.asc())

    items = session.exec(query).all()
    price_map = get_last_price_map(session)

    response = []
    for item in items:
        history = price_map.get(item.id, {})
        # If item has stored last_store from receipt confirm, use that if history store is not set
        store = history.get("last_store") or item.last_store
        response.append(
            ItemRead(
                id=item.id,
                name=item.name,
                generic_name=item.generic_name or item.name,
                brand=item.brand or "Unbranded",
                last_store=store,
                category=item.category,
                kitchen_zone=item.kitchen_zone,
                default_unit=item.default_unit,
                is_staple=item.is_staple,
                created_at=item.created_at,
                last_paid_price=history.get("last_paid_price"),
                last_unit_price=history.get("last_unit_price"),
                last_trip_date=history.get("last_trip_date"),
            )
        )
    return response

@router.post("", response_model=ItemRead, status_code=status.HTTP_201_CREATED)
def create_item(item_in: ItemCreate, session: Session = Depends(get_session)):
    existing = session.exec(select(Item).where(Item.name == item_in.name.strip())).first()
    if existing:
        raise HTTPException(status_code=400, detail="Item with this name already exists")
    
    brand = item_in.brand.strip() if item_in.brand else "Unbranded"
    generic = item_in.generic_name.strip() if item_in.generic_name else item_in.name.strip()

    item = Item(
        name=item_in.name.strip(),
        generic_name=generic,
        brand=brand,
        last_store=item_in.last_store,
        category=item_in.category.strip(),
        kitchen_zone=item_in.kitchen_zone.strip(),
        default_unit=item_in.default_unit.strip(),
        is_staple=item_in.is_staple,
    )
    session.add(item)
    session.commit()
    session.refresh(item)
    return ItemRead(
        id=item.id,
        name=item.name,
        generic_name=item.generic_name,
        brand=item.brand,
        last_store=item.last_store,
        category=item.category,
        kitchen_zone=item.kitchen_zone,
        default_unit=item.default_unit,
        is_staple=item.is_staple,
        created_at=item.created_at,
    )

@router.put("/{item_id}", response_model=ItemRead)
def update_item(item_id: int, item_in: ItemUpdate, session: Session = Depends(get_session)):
    item = session.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")

    if item_in.name is not None and item_in.name.strip() != item.name:
        existing = session.exec(select(Item).where(Item.name == item_in.name.strip())).first()
        if existing and existing.id != item_id:
            raise HTTPException(status_code=400, detail="Item with this name already exists")
        item.name = item_in.name.strip()

    if item_in.generic_name is not None:
        item.generic_name = item_in.generic_name.strip()
    if item_in.brand is not None:
        item.brand = item_in.brand.strip()
    if item_in.last_store is not None:
        item.last_store = item_in.last_store.strip()
    if item_in.category is not None:
        item.category = item_in.category.strip()
    if item_in.kitchen_zone is not None:
        item.kitchen_zone = item_in.kitchen_zone.strip()
    if item_in.default_unit is not None:
        item.default_unit = item_in.default_unit.strip()
    if item_in.is_staple is not None:
        item.is_staple = item_in.is_staple

    session.add(item)
    session.commit()
    session.refresh(item)

    price_map = get_last_price_map(session)
    history = price_map.get(item.id, {})
    return ItemRead(
        id=item.id,
        name=item.name,
        generic_name=item.generic_name,
        brand=item.brand,
        last_store=history.get("last_store") or item.last_store,
        category=item.category,
        kitchen_zone=item.kitchen_zone,
        default_unit=item.default_unit,
        is_staple=item.is_staple,
        created_at=item.created_at,
        last_paid_price=history.get("last_paid_price"),
        last_unit_price=history.get("last_unit_price"),
        last_trip_date=history.get("last_trip_date"),
    )

@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(item_id: int, session: Session = Depends(get_session)):
    item = session.get(Item, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    # Remove any list_items referencing this item
    list_items = session.exec(select(ListItem).where(ListItem.item_id == item_id)).all()
    for li in list_items:
        session.delete(li)

    session.delete(item)
    session.commit()
    return None
