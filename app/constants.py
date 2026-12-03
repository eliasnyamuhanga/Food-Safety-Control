"""Shared domain constants and role definitions."""

ROLE_SUPER_ADMIN = "super_admin"
ROLE_BUSINESS_OWNER = "business_owner"
ROLE_INSPECTOR = "food_safety_inspector"
ROLE_STAFF = "staff"
ROLE_PUBLIC = "public_user"

ROLE_DEFINITIONS = {
    ROLE_SUPER_ADMIN: {
        "name": "Super Administrator",
        "description": "Manages the platform, organizations, users and system-wide reporting.",
    },
    ROLE_BUSINESS_OWNER: {
        "name": "Business Owner",
        "description": "Manages an organization, its devices, people, food records and reports.",
    },
    ROLE_INSPECTOR: {
        "name": "Food Safety Inspector",
        "description": "Conducts inspections, records findings and verifies corrective actions.",
    },
    ROLE_STAFF: {
        "name": "Staff Member",
        "description": "Monitors assigned equipment, receives alerts and records actions.",
    },
    ROLE_PUBLIC: {
        "name": "Public User",
        "description": "Accesses approved food-safety education and public information.",
    },
}

ADMIN_ROLES = (ROLE_SUPER_ADMIN, ROLE_BUSINESS_OWNER)
OPERATIONAL_ROLES = (ROLE_SUPER_ADMIN, ROLE_BUSINESS_OWNER, ROLE_INSPECTOR, ROLE_STAFF)
MANAGER_ROLES = (ROLE_SUPER_ADMIN, ROLE_BUSINESS_OWNER)

ORGANIZATION_TYPES = [
    "restaurant",
    "hotel",
    "university_cafeteria",
    "school_cafeteria",
    "food_vendor",
    "market",
    "supermarket",
    "food_processor",
    "household",
    "transport_storage",
    "public_health_authority",
    "other",
]

LOCATION_TYPES = [
    "cold_room",
    "refrigerator",
    "freezer",
    "dry_store",
    "display",
    "transport",
    "other",
]

ALERT_TYPES = [
    "temperature_high",
    "temperature_low",
    "device_stale",
    "device_offline",
    "anomaly",
    "food_expiry",
    "inspection_overdue",
]

ALERT_SEVERITIES = ["info", "warning", "critical"]
ALERT_STATUSES = ["open", "acknowledged", "resolved"]
ACTION_PRIORITIES = ["low", "medium", "high", "critical"]
ACTION_STATUSES = ["open", "in_progress", "completed", "verified"]
FOOD_STATUSES = ["stored", "consumed", "discarded", "expired"]
INSPECTION_STATUSES = ["scheduled", "in_progress", "completed"]

DEFAULT_FOOD_CATEGORIES = [
    {
        "name": "Cooked Food",
        "name_sw": "Chakula Kilichopikwa",
        "description": "Cooked meals and leftovers requiring time/temperature control.",
        "min_safe_temp_c": 0,
        "max_safe_temp_c": 5,
        "default_shelf_life_days": 3,
    },
    {
        "name": "Raw Meat & Poultry",
        "name_sw": "Nyama Mbichi na Kuku",
        "description": "Raw animal products stored under refrigeration or freezing.",
        "min_safe_temp_c": 0,
        "max_safe_temp_c": 4,
        "default_shelf_life_days": 2,
    },
    {
        "name": "Dairy",
        "name_sw": "Maziwa na Bidhaa za Maziwa",
        "description": "Milk, yoghurt, cheese and related products.",
        "min_safe_temp_c": 0,
        "max_safe_temp_c": 5,
        "default_shelf_life_days": 5,
    },
    {
        "name": "Seafood",
        "name_sw": "Samaki na Vyakula vya Baharini",
        "description": "Fresh and frozen fish and seafood.",
        "min_safe_temp_c": -1,
        "max_safe_temp_c": 2,
        "default_shelf_life_days": 2,
    },
    {
        "name": "Fresh Produce",
        "name_sw": "Mboga na Matunda",
        "description": "Fruit and vegetables held in cool or ambient storage.",
        "min_safe_temp_c": 4,
        "max_safe_temp_c": 12,
        "default_shelf_life_days": 7,
    },
    {
        "name": "Frozen Foods",
        "name_sw": "Vyakula Vilivyogandishwa",
        "description": "Products held frozen until preparation.",
        "min_safe_temp_c": -30,
        "max_safe_temp_c": -15,
        "default_shelf_life_days": 90,
    },
    {
        "name": "Beverages",
        "name_sw": "Vinywaji",
        "description": "Bottled and prepared drinks.",
        "min_safe_temp_c": 0,
        "max_safe_temp_c": 25,
        "default_shelf_life_days": 30,
    },
    {
        "name": "Dry Goods",
        "name_sw": "Vyakula Vikavu",
        "description": "Rice, flour, grains and shelf-stable products.",
        "min_safe_temp_c": 10,
        "max_safe_temp_c": 30,
        "default_shelf_life_days": 180,
    },
]

EDUCATION_TOPICS = [
    {
        "id": "danger-zone",
        "title_en": "The temperature danger zone",
        "title_sw": "Eneo la hatari la joto",
        "summary_en": "Many bacteria multiply fastest between 5 °C and 60 °C. Keep cold food cold and hot food hot, and check with a calibrated probe thermometer.",
        "summary_sw": "Bakteria wengi huzaliana haraka kati ya 5 °C na 60 °C. Weka chakula baridi kwenye joto la chini na chakula moto liwe moto, na tumia kipimajoto kilichopimwa.",
        "icon": "thermometer",
    },
    {
        "id": "hand-hygiene",
        "title_en": "Hand hygiene",
        "title_sw": "Usafi wa mikono",
        "summary_en": "Wash hands with soap and safe water for at least 20 seconds before handling food and after using the toilet, coughing or touching waste.",
        "summary_sw": "Osha mikono kwa sabuni na maji salama kwa sekunde 20 kabla ya kushika chakula na baada ya choo, kukohoa au kugusa taka.",
        "icon": "hand",
    },
    {
        "id": "separation",
        "title_en": "Prevent cross-contamination",
        "title_sw": "Zuia uchafuzi mtambuka",
        "summary_en": "Use separate boards, utensils and storage areas for raw meat and ready-to-eat food. Never wash raw poultry where ready-to-eat food is prepared.",
        "summary_sw": "Tumia mbao, vyombo na maeneo tofauti kwa nyama mbichi na chakula tayari kula. Usioshe kuku mbichi mahali chakula tayari kula kinapandaliwa.",
        "icon": "shield",
    },
    {
        "id": "cooking",
        "title_en": "Cook thoroughly",
        "title_sw": "Pika vizuri",
        "summary_en": "Use a probe thermometer to confirm safe internal temperatures according to your approved SOP. Colour alone is not a reliable indicator.",
        "summary_sw": "Tumia kipimajoto cha ndani kuthibitisha joto salama kwa mujibu wa taratibu zako zilizoidhinishwa. Rangi pekee si kipimo cha kuaminika.",
        "icon": "flame",
    },
    {
        "id": "storage",
        "title_en": "Store food correctly",
        "title_sw": "Hifadhi chakula ipasavyo",
        "summary_en": "Cover food, label dates, keep raw meat below ready-to-eat items, and rotate stock. Follow the manufacturer's storage instructions.",
        "summary_sw": "Funika chakula, andika tarehe, weka nyama mbichi chini ya vyakula tayari kula, na badilisha akiba kwa zamu. Fuata maelekezo ya mtengenezaji.",
        "icon": "package",
    },
    {
        "id": "water",
        "title_en": "Safe water and clean surfaces",
        "title_sw": "Maji salama na nyuso safi",
        "summary_en": "Use safe water for cooking and cleaning. Sanitize food-contact surfaces regularly and keep waste away from preparation areas.",
        "summary_sw": "Tumia maji salama kupika na kusafisha. Safisha nyuso zinazogusa chakula mara kwa mara na weka taka mbali na maeneo ya kuandaa chakula.",
        "icon": "droplets",
    },
]
