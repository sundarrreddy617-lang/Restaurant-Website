(function (global) {
  const products = [
    { id: "bruschetta", name: "Tomato Basil Bruschetta", category: "Starters", price: 229, description: "Toasted sourdough, ripe tomatoes, basil & a drizzle of olive oil.", photo: "photo-1572695157366-5e585ab2b69f" },
    { id: "paneer-tikka", name: "Smoky Paneer Tikka", category: "Starters", price: 299, description: "Tandoor-charred paneer, peppers & our mint yogurt dip.", photo: "photo-1599487488170-d11ec9c172f0" },
    { id: "crispy-calamari", name: "Golden French Fries", category: "Starters", price: 99, description: "Crispy golden potato fries with a pinch of sea salt.", photo: "photo-1573080496219-bb080dd4f877" },
    { id: "stuffed-mushrooms", name: "Herb Stuffed Mushrooms", category: "Starters", price: 269, description: "Roasted mushrooms filled with herby cheese and breadcrumbs.", photo: "photo-1504544750208-dc0358e63f7f" },
    { id: "chicken-wings", name: "Sticky Chilli Wings", category: "Starters", price: 329, description: "Crispy chicken wings tossed in our sweet chilli glaze.", photo: "photo-1527477396000-e27163b481c2" },
    { id: "alfredo-pasta", name: "Cheese Burst Pizza", category: "Pizza", price: 299, description: "A golden crust loaded with molten cheese and our house pizza sauce.", photo: "photo-1574071318508-1cdbab80d002" },
    { id: "grilled-salmon", name: "Farmhouse Pizza", category: "Pizza", price: 329, description: "Bell peppers, onion, sweet corn and mozzarella on a crisp crust.", photo: "photo-1604382354936-07c5d9983bd3" },
    { id: "mushroom-risotto", name: "Chicken Burger", category: "Burgers", price: 149, description: "Juicy grilled chicken, lettuce and house sauce in a toasted bun.", photo: "photo-1568901346375-23c9450c58cd" },
    { id: "roast-chicken", name: "Crispy Chicken Burger", category: "Burgers", price: 189, description: "Crispy chicken, crunchy slaw and creamy pepper mayo.", photo: "photo-1520072959219-c595dc870360" },
    { id: "veggie-bowl", name: "Aloo Tikki Burger", category: "Burgers", price: 129, description: "Spiced potato patty, fresh lettuce and tangy mint chutney.", photo: "photo-1550547660-d9450f859349" },
    { id: "butter-chicken", name: "Butter Chicken", category: "Indian Food", price: 249, description: "Tandoori chicken in a rich, silky tomato-butter gravy.", photo: "photo-1603894584373-5ac82b2ae398" },
    { id: "dal-makhani", name: "Dal Makhani", category: "Indian Food", price: 329, description: "Black lentils simmered overnight with cream and spices.", photo: "photo-1546833999-b9f581a1996d" },
    { id: "chicken-biryani", name: "Chicken Biryani", category: "Indian Food", price: 220, description: "Fragrant basmati rice layered with spiced chicken and saffron.", photo: "photo-1589302168068-964664d93dc0" },
    { id: "palak-paneer", name: "Paneer Butter Masala", category: "Indian Food", price: 190, description: "Soft paneer in a creamy tomato-butter gravy with gentle spices.", photo: "photo-1631452180519-c014fe946bc7" },
    { id: "chole-bhature", name: "Veg Biryani", category: "Indian Food", price: 160, description: "Basmati rice, seasonal vegetables and fragrant biryani spices.", photo: "photo-1589302168068-964664d93dc0" },
    { id: "hakka-noodles", name: "Veg Hakka Noodles", category: "Chinese Food", price: 299, description: "Wok-tossed noodles, crunchy vegetables & house soy sauce.", photo: "photo-1585032226651-759b368d7246" },
    { id: "chilli-chicken", name: "Chilli Chicken", category: "Chinese Food", price: 369, description: "Tender chicken, green chilli, peppers & a little wok fire.", photo: "photo-1525755662778-989d0524087e" },
    { id: "veg-manchurian", name: "Veg Manchurian", category: "Chinese Food", price: 299, description: "Crispy vegetable bites in our ginger-garlic Manchurian sauce.", photo: "photo-1563245372-f21724e3856d" },
    { id: "chicken-fried-rice", name: "Chicken Fried Rice", category: "Chinese Food", price: 339, description: "Wok-fired rice, egg, chicken & spring onion.", photo: "photo-1603133872878-684f208fb84b" },
    { id: "spring-rolls", name: "Crispy Spring Rolls", category: "Chinese Food", price: 249, description: "Golden rolls packed with vegetables, served with chilli dip.", photo: "photo-1544025162-d76694265947" },
    { id: "margherita", name: "Margherita Pizza", category: "Pizza", price: 199, description: "Hand-stretched crust, tomato, fresh mozzarella and basil.", photo: "photo-1574071318508-1cdbab80d002" },
    { id: "pepperoni-pizza", name: "Pepperoni Feast Pizza", category: "Pizza", price: 349, description: "Our signature tomato sauce, mozzarella and savoury pepperoni.", photo: "photo-1628840042765-356cda07504e" },
    { id: "veggie-burger", name: "Garden Crunch Burger", category: "Burgers", price: 139, description: "Crispy veggie patty, lettuce, tomato and our house sauce.", photo: "photo-1520072959219-c595dc870360" },
    { id: "smash-burger", name: "Double Smash Burger", category: "Burgers", price: 229, description: "Two juicy smashed patties, cheddar and caramelised onion.", photo: "photo-1568901346375-23c9450c58cd" },
    { id: "bbq-pizza", name: "BBQ Chicken Pizza", category: "Pizza", price: 329, description: "Smoky barbecue chicken, red onion and a cheesy crust.", photo: "photo-1604382354936-07c5d9983bd3" },
    { id: "chocolate-cake", name: "Chocolate Brownie", category: "Desserts", price: 120, description: "A rich, fudgy chocolate brownie with a soft centre.", photo: "photo-1606313564200-e75d5e30476c" },
    { id: "gulab-jamun", name: "Warm Gulab Jamun", category: "Desserts", price: 149, description: "Two soft milk dumplings, gently soaked in cardamom syrup.", photo: "photo-1488477181946-6428a0291777" },
    { id: "tiramisu", name: "Classic Tiramisu", category: "Desserts", price: 279, description: "Espresso-soaked sponge, mascarpone cream & cocoa.", photo: "photo-1571877227200-a0d98ea607e9" },
    { id: "cheesecake", name: "Strawberry Cheesecake", category: "Desserts", price: 269, description: "Creamy baked cheesecake with a bright berry topping.", photo: "photo-1533134242443-d4fd215305ad" },
    { id: "rasmalai", name: "Saffron Rasmalai", category: "Desserts", price: 189, description: "Soft cottage cheese, saffron milk & toasted pistachio.", photo: "photo-1488477181946-6428a0291777" },
    { id: "mango-lassi", name: "Mango Lassi", category: "Beverages", price: 159, description: "Alphonso mango, creamy yogurt & a little cardamom.", photo: "photo-1546173159-315724a31696" },
    { id: "masala-chai", name: "House Masala Chai", category: "Beverages", price: 89, description: "A comforting cup brewed with warming house spices.", photo: "photo-1571934811356-5cc061b6821f" },
    { id: "cold-coffee", name: "Creamy Cold Coffee", category: "Beverages", price: 90, description: "Bold coffee, chilled milk and a generous swirl of cream.", photo: "photo-1461023058943-07fcbe16d735" },
    { id: "lemonade", name: "Fresh Mint Lemonade", category: "Beverages", price: 129, description: "Freshly squeezed lemon, garden mint & sparkling water.", photo: "photo-1544145945-f90425340c7e" },
    { id: "filter-coffee", name: "South Indian Filter Coffee", category: "Beverages", price: 109, description: "Strong, aromatic filter coffee, pulled just right.", photo: "photo-1509042239860-f550ce710b93" }
  ];

  global.FOODIES_PRODUCTS = products;
  if (typeof module !== "undefined" && module.exports) module.exports = products;
})(typeof window !== "undefined" ? window : globalThis);
