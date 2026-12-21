from datetime import date, timedelta
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from backend.database import get_session
from backend.main import app
from backend.models import Item, ListItem, ShoppingList, normalize_unit_price


@pytest.fixture(name="session")
def session_fixture():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SQLModel.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


@pytest.fixture(name="client")
def client_fixture(session: Session, monkeypatch):
    monkeypatch.delenv("APP_PASSWORD", raising=False)

    def get_session_override():
        yield session

    app.dependency_overrides[get_session] = get_session_override
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_price_history_unit_normalization_mixed_pack_sizes(client: TestClient, session: Session):
    item_500g = Item(
        name="Tata Sampann Urad Dal 500g",
        generic_name="Urad Dal",
        brand="Tata Sampann",
        category="Pulses & Grains",
        kitchen_zone="Pantry",
        default_unit="g",
    )
    item_1kg = Item(
        name="Premia Urad Dal 1kg",
        generic_name="Urad Dal",
        brand="Premia",
        category="Pulses & Grains",
        kitchen_zone="Pantry",
        default_unit="kg",
    )
    session.add(item_500g)
    session.add(item_1kg)
    session.commit()
    session.refresh(item_500g)
    session.refresh(item_1kg)

    trip1 = ShoppingList(
        store_name="Reliance Smart",
        trip_date=date(2026, 9, 10),
        status="completed",
        total_bill_amount=80.0,
    )
    trip2 = ShoppingList(
        store_name="DMart",
        trip_date=date(2026, 10, 15),
        status="completed",
        total_bill_amount=155.0,
    )
    session.add(trip1)
    session.add(trip2)
    session.commit()
    session.refresh(trip1)
    session.refresh(trip2)

    li1 = ListItem(
        list_id=trip1.id,
        item_id=item_500g.id,
        needed_qty=500,
        unit="g",
        is_checked_in_cart=True,
        price_paid=80.0,
        unit_price=normalize_unit_price(80.0, 500, "g"),
    )
    li2 = ListItem(
        list_id=trip2.id,
        item_id=item_1kg.id,
        needed_qty=1,
        unit="kg",
        is_checked_in_cart=True,
        price_paid=155.0,
        unit_price=normalize_unit_price(155.0, 1, "kg"),
    )
    session.add(li1)
    session.add(li2)
    session.commit()

    resp = client.get("/api/analytics/price-history", params={"generic_name": "urad dal"})
    assert resp.status_code == 200
    data = resp.json()

    assert data["generic_name"] == "Urad Dal"
    assert data["normalized_unit"] == "kg"
    assert data["brands"] == ["Premia", "Tata Sampann"]
    assert data["stores"] == ["DMart", "Reliance Smart"]
    assert len(data["points"]) == 2

    # 500g at Rs 80 -> Rs 160/kg, 1kg at Rs 155 -> Rs 155/kg
    assert data["points"][0]["unit_price"] == 160.0
    assert data["points"][1]["unit_price"] == 155.0

    summary = data["summary"]
    assert summary["min_unit_price"] == 155.0
    assert summary["min_store"] == "DMart"
    assert summary["max_unit_price"] == 160.0
    assert summary["avg_unit_price"] == 157.5
    assert summary["latest_unit_price"] == 155.0
    assert summary["latest_store"] == "DMart"

    # Brand filter
    brand_resp = client.get(
        "/api/analytics/price-history",
        params={"generic_name": "Urad Dal", "brand": "Tata Sampann"},
    )
    assert brand_resp.status_code == 200
    brand_data = brand_resp.json()
    assert len(brand_data["points"]) == 1
    assert brand_data["points"][0]["unit_price"] == 160.0
    assert brand_data["brands"] == ["Premia", "Tata Sampann"]


def test_store_comparison_multi_store_and_single_store(client: TestClient, session: Session):
    dal = Item(
        name="Toor Dal 1kg",
        generic_name="Toor Dal",
        brand="Unbranded",
        category="Pulses & Grains",
        kitchen_zone="Pantry",
        default_unit="kg",
    )
    salt = Item(
        name="Tata Salt 1kg",
        generic_name="Salt",
        brand="Tata",
        category="Spices",
        kitchen_zone="Spice Rack",
        default_unit="kg",
    )
    session.add(dal)
    session.add(salt)
    session.commit()
    session.refresh(dal)
    session.refresh(salt)

    t_dmart = ShoppingList(store_name="DMart", trip_date=date(2026, 9, 5), status="completed")
    t_rel = ShoppingList(store_name="Reliance Smart", trip_date=date(2026, 10, 5), status="completed")
    session.add(t_dmart)
    session.add(t_rel)
    session.commit()
    session.refresh(t_dmart)
    session.refresh(t_rel)

    # Toor Dal bought at both DMart (140/kg) and Reliance Smart (158/kg)
    session.add(
        ListItem(
            list_id=t_dmart.id,
            item_id=dal.id,
            needed_qty=1,
            unit="kg",
            is_checked_in_cart=True,
            price_paid=140.0,
            unit_price=140.0,
        )
    )
    session.add(
        ListItem(
            list_id=t_rel.id,
            item_id=dal.id,
            needed_qty=1,
            unit="kg",
            is_checked_in_cart=True,
            price_paid=158.0,
            unit_price=158.0,
        )
    )
    # Salt bought only at Reliance Smart
    session.add(
        ListItem(
            list_id=t_rel.id,
            item_id=salt.id,
            needed_qty=1,
            unit="kg",
            is_checked_in_cart=True,
            price_paid=28.0,
            unit_price=28.0,
        )
    )
    session.commit()

    # Multi-store returns winner and savings
    resp_dal = client.get("/api/analytics/store-comparison", params={"generic_name": "Toor Dal"})
    assert resp_dal.status_code == 200
    dal_list = resp_dal.json()
    assert len(dal_list) == 1
    assert dal_list[0]["cheapest_store"] == "DMart"
    assert dal_list[0]["cheapest_avg_price"] == 140.0
    assert dal_list[0]["savings_per_unit"] == 18.0
    assert dal_list[0]["normalized_unit"] == "kg"

    # Single-store returns empty
    resp_salt = client.get("/api/analytics/store-comparison", params={"generic_name": "Salt"})
    assert resp_salt.status_code == 200
    assert resp_salt.json() == []

    # Active trip enrichment: Dal has store_comparison, Salt has null
    active_trip = ShoppingList(store_name="Reliance Smart", trip_date=date.today(), status="active")
    session.add(active_trip)
    session.commit()
    session.refresh(active_trip)

    session.add(ListItem(list_id=active_trip.id, item_id=dal.id, needed_qty=1, unit="kg"))
    session.add(ListItem(list_id=active_trip.id, item_id=salt.id, needed_qty=1, unit="kg"))
    session.commit()

    active_resp = client.get("/api/trips/active")
    assert active_resp.status_code == 200
    items_by_name = {i["generic_name"]: i for i in active_resp.json()["items"]}
    assert items_by_name["Toor Dal"]["store_comparison"] is not None
    assert items_by_name["Toor Dal"]["store_comparison"]["cheapest_store"] == "DMart"
    assert items_by_name["Toor Dal"]["store_comparison"]["savings_per_unit"] == 18.0
    assert items_by_name["Salt"]["store_comparison"] is None


def test_monthly_spend_with_fallback(client: TestClient, session: Session):
    item = Item(
        name="Sunflower Oil 1L",
        generic_name="Sunflower Oil",
        brand="Fortune",
        category="Oils & Ghee",
        kitchen_zone="Pantry",
        default_unit="L",
    )
    session.add(item)
    session.commit()
    session.refresh(item)

    recent_month = date.today().replace(day=15)
    t1 = ShoppingList(
        store_name="Reliance Smart",
        trip_date=recent_month,
        status="completed",
        total_bill_amount=1200.0,
    )
    t2 = ShoppingList(
        store_name="DMart",
        trip_date=recent_month - timedelta(days=2),
        status="completed",
        total_bill_amount=None,
    )
    session.add(t1)
    session.add(t2)
    session.commit()
    session.refresh(t1)
    session.refresh(t2)

    # Fallback sum for t2
    session.add(
        ListItem(
            list_id=t2.id,
            item_id=item.id,
            needed_qty=2,
            unit="L",
            is_checked_in_cart=True,
            price_paid=310.0,
            unit_price=155.0,
        )
    )
    session.commit()

    resp = client.get("/api/analytics/monthly-spend", params={"months": 12})
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 1
    expected_month = recent_month.strftime("%Y-%m")
    matching = [m for m in data if m["month"] == expected_month]
    assert len(matching) == 1
    assert matching[0]["by_store"]["Reliance Smart"] == 1200.0
    assert matching[0]["by_store"]["DMart"] == 310.0
    assert matching[0]["total"] == 1510.0
