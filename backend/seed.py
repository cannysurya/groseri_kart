from sqlmodel import Session, select
from backend.models import Item

SEED_ITEMS = [
    # Pulses & Grains
    {"name": "Ponni Boiled Rice", "generic_name": "Ponni Rice", "brand": "Unbranded", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Toor Dal", "generic_name": "Toor Dal", "brand": "Unbranded", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Urad Dal (Gota)", "generic_name": "Urad Dal", "brand": "Unbranded", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Moong Dal", "generic_name": "Moong Dal", "brand": "Unbranded", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Chana Dal", "generic_name": "Chana Dal", "brand": "Unbranded", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Aashirvaad Shudh Chakki Atta", "generic_name": "Wheat Atta", "brand": "Aashirvaad", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Madhur Pure Sugar", "generic_name": "Sugar", "brand": "Madhur", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},
    {"name": "Raw Peanuts (Groundnuts)", "generic_name": "Peanuts", "brand": "Unbranded", "category": "Pulses & Grains", "kitchen_zone": "Pantry", "default_unit": "kg", "is_staple": True},

    # Oils & Ghee
    {"name": "Fortune Sunlite Sunflower Oil", "generic_name": "Sunflower Oil", "brand": "Fortune", "category": "Oils & Ghee", "kitchen_zone": "Pantry", "default_unit": "L", "is_staple": True},
    {"name": "Idhayam Gingelly Oil", "generic_name": "Gingelly Oil", "brand": "Idhayam", "category": "Oils & Ghee", "kitchen_zone": "Pantry", "default_unit": "L", "is_staple": True},
    {"name": "GRB Pure Ghee", "generic_name": "Ghee", "brand": "GRB", "category": "Oils & Ghee", "kitchen_zone": "Pantry", "default_unit": "ml", "is_staple": True},

    # Spices
    {"name": "Tata Salt (Iodized)", "generic_name": "Salt", "brand": "Tata", "category": "Spices", "kitchen_zone": "Spice Rack", "default_unit": "kg", "is_staple": True},
    {"name": "Everest Turmeric Powder", "generic_name": "Turmeric Powder", "brand": "Everest", "category": "Spices", "kitchen_zone": "Spice Rack", "default_unit": "g", "is_staple": True},
    {"name": "Everest Kashmirilal Chilli Powder", "generic_name": "Chilli Powder", "brand": "Everest", "category": "Spices", "kitchen_zone": "Spice Rack", "default_unit": "g", "is_staple": True},
    {"name": "Aachi Sambar Powder", "generic_name": "Sambar Powder", "brand": "Aachi", "category": "Spices", "kitchen_zone": "Spice Rack", "default_unit": "g", "is_staple": True},
    {"name": "Mustard Seeds (Kadugu)", "generic_name": "Mustard Seeds", "brand": "Unbranded", "category": "Spices", "kitchen_zone": "Spice Rack", "default_unit": "g", "is_staple": True},
    {"name": "Cumin Seeds (Jeera)", "generic_name": "Cumin Seeds", "brand": "Unbranded", "category": "Spices", "kitchen_zone": "Spice Rack", "default_unit": "g", "is_staple": True},

    # Snacks & Beverages
    {"name": "Red Label Tea Powder", "generic_name": "Tea Powder", "brand": "Red Label", "category": "Snacks & Beverages", "kitchen_zone": "Pantry", "default_unit": "g", "is_staple": True},
    {"name": "Narasu's Udhayam Filter Coffee", "generic_name": "Filter Coffee", "brand": "Narasu's", "category": "Snacks & Beverages", "kitchen_zone": "Pantry", "default_unit": "g", "is_staple": True},

    # Dairy
    {"name": "Amul Taaza Toned Milk", "generic_name": "Milk", "brand": "Amul", "category": "Dairy", "kitchen_zone": "Fridge", "default_unit": "L", "is_staple": True},
    {"name": "Milky Mist Paneer", "generic_name": "Paneer", "brand": "Milky Mist", "category": "Dairy", "kitchen_zone": "Fridge", "default_unit": "g", "is_staple": False},

    # Cleaning & Utility
    {"name": "Vim Dishwash Liquid Gel", "generic_name": "Dishwash Gel", "brand": "Vim", "category": "Cleaning", "kitchen_zone": "Cleaning & Utility", "default_unit": "ml", "is_staple": True},
    {"name": "Surf Excel Matic Detergent", "generic_name": "Laundry Detergent", "brand": "Surf Excel", "category": "Cleaning", "kitchen_zone": "Cleaning & Utility", "default_unit": "kg", "is_staple": True},
    {"name": "Harpic Power Plus Toilet Cleaner", "generic_name": "Toilet Cleaner", "brand": "Harpic", "category": "Cleaning", "kitchen_zone": "Bathroom", "default_unit": "ml", "is_staple": True},

    # Toiletries
    {"name": "Dettol Original Bathing Soap", "generic_name": "Bathing Soap", "brand": "Dettol", "category": "Toiletries", "kitchen_zone": "Bathroom", "default_unit": "pack", "is_staple": True},
    {"name": "Colgate Strong Teeth Toothpaste", "generic_name": "Toothpaste", "brand": "Colgate", "category": "Toiletries", "kitchen_zone": "Bathroom", "default_unit": "g", "is_staple": True},
]

def seed_database(session: Session) -> None:
    statement = select(Item)
    existing = session.exec(statement).first()
    if not existing:
        for item_data in SEED_ITEMS:
            item = Item(**item_data)
            session.add(item)
        session.commit()
