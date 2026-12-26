export type FoodKind = 'dish' | 'grain' | 'protein' | 'dairy' | 'fruit' | 'vegetable' | 'nuts' | 'drink' | 'fast' | 'snack' | 'sweet' | 'ingredient'

/** Nutrition is per 100 g. Portion is one normal serving. */
export interface BuiltInFood {
  id: string; name: string; kind: FoodKind; source: 'standard' | 'usda'
  kcal: number; protein: number; fat: number; carbs: number
  portion: string; grams: number
  /** Other names people search for */
  also: string
}

/** Never suggested as a meal */
export const NOT_A_MEAL: ReadonlySet<string> = new Set<FoodKind>(['ingredient', 'snack', 'sweet'])

export const STANDARD_NOTE = 'Values: USDA FoodData Central and common reference values'

type Per100 = [kcal: number, protein: number, fat: number, carbs: number]
const item = (source: BuiltInFood['source']) => (kind: FoodKind, id: string, name: string, [kcal, protein, fat, carbs]: Per100, portion: string, grams: number, also = ''): BuiltInFood =>
  ({ id, name, kind, source, kcal, protein, fat, carbs, portion, grams, also })
const std = item('standard')
/** Copied by a script from USDA FoodData Central, FNDDS, October 2024 */
const usda = item('usda')

export const BUILT_IN_FOODS: BuiltInFood[] = [
  std('grain', 'paratha', 'Paratha', [326, 6.4, 13.2, 45.4], '1 paratha', 80, 'pratha'),
  std('grain', 'naan', 'Naan, plain', [291, 9.6, 5.7, 50.4], '1 naan', 120, 'nan'),
  std('grain', 'white_rice', 'White rice, boiled', [130, 2.7, 0.3, 28.2], '1 cup cooked', 160, 'chawal'),
  std('grain', 'potato', 'Potato, boiled', [87, 1.9, 0.1, 20.1], '1 medium', 150, 'aloo'),
  std('grain', 'oats', 'Oats, dry', [389, 16.9, 6.9, 66.3], '1 small bowl, dry', 40, 'porridge'),
  std('grain', 'white_bread', 'White bread', [266, 8.9, 3.3, 49.4], '1 slice', 28, 'toast double roti'),
  std('grain', 'brown_bread', 'Whole wheat bread', [252, 12.5, 3.5, 42.7], '1 slice', 32, 'brown toast'),

  std('protein', 'boiled_egg', 'Egg, boiled', [155, 12.6, 10.6, 1.1], '1 large egg', 50, 'anda eggs'),
  std('protein', 'fried_egg', 'Egg, fried', [196, 13.6, 14.8, 0.8], '1 large egg', 46, 'anda eggs'),
  std('protein', 'egg_white', 'Egg white', [52, 10.9, 0.2, 0.7], '1 large egg white', 33, 'anda eggs'),
  std('protein', 'chicken_breast', 'Chicken breast, cooked', [165, 31.0, 3.6, 0], '1 piece', 120, 'murgh grilled'),
  std('protein', 'chicken_thigh', 'Chicken thigh, cooked, no skin', [209, 25.9, 10.9, 0], '1 large piece', 100, 'murgh leg'),
  std('protein', 'beef_mince', 'Beef mince, cooked', [250, 25.9, 15.4, 0], '1 small bowl', 100, 'qeema keema ground'),
  std('protein', 'white_fish', 'White fish, cooked', [128, 26.2, 2.7, 0], '1 fillet', 120, 'machli tilapia'),
  std('protein', 'tuna', 'Tuna in water, drained', [116, 25.5, 0.8, 0], '1 small tin', 100, 'fish machli canned'),
  std('protein', 'lentils', 'Lentils, boiled, no oil', [116, 9.0, 0.4, 20.1], '1 bowl', 200, 'daal dal masoor'),
  std('protein', 'chickpeas', 'Chickpeas, boiled', [164, 8.9, 2.6, 27.4], '1 cup', 160, 'chana chole channa'),
  std('protein', 'kidney_beans', 'Kidney beans, boiled', [127, 8.7, 0.5, 22.8], '1 cup', 170, 'rajma lobia'),
  std('protein', 'whey', 'Whey protein powder', [395, 78.0, 6.0, 7.0], '1 scoop', 30, 'shake'),

  std('dairy', 'cow_milk', 'Whole milk, cow', [61, 3.2, 3.3, 4.8], '1 glass', 250, 'doodh'),
  std('dairy', 'buffalo_milk', 'Whole milk, buffalo', [97, 3.8, 6.9, 5.2], '1 glass', 250, 'doodh'),
  std('dairy', 'yoghurt', 'Yoghurt, whole milk', [61, 3.5, 3.3, 4.7], '1 bowl', 150, 'dahi yogurt curd'),
  std('dairy', 'greek_yoghurt', 'Greek yoghurt, fat free', [59, 10.2, 0.4, 3.6], '1 bowl', 170, 'dahi yogurt'),

  std('fruit', 'banana', 'Banana', [89, 1.1, 0.3, 22.8], '1 medium', 118, 'kela'),
  std('fruit', 'apple', 'Apple', [52, 0.3, 0.2, 13.8], '1 medium', 180, 'saib seb'),
  std('fruit', 'dates', 'Dates, large', [277, 1.8, 0.2, 75.0], '1 large date', 24, 'khajoor medjool'),
  std('fruit', 'mango', 'Mango', [60, 0.8, 0.4, 15.0], '1 cup, sliced', 165, 'aam'),
  std('fruit', 'orange', 'Orange', [47, 0.9, 0.1, 11.8], '1 medium', 130, 'malta kinnow'),
  std('vegetable', 'cucumber', 'Cucumber', [15, 0.7, 0.1, 3.6], '1 small bowl', 100, 'kheera salad'),

  std('nuts', 'peanuts', 'Peanuts, roasted', [585, 23.7, 49.7, 21.5], '1 handful', 30, 'moongphali'),
  std('nuts', 'almonds', 'Almonds', [579, 21.2, 49.9, 21.6], '1 handful', 30, 'badam'),
  std('nuts', 'peanut_butter', 'Peanut butter', [588, 25.0, 50.0, 20.0], '1 tablespoon', 16),

  std('drink', 'tea_milk', 'Tea with milk, no sugar', [30, 1.6, 1.6, 2.4], '1 cup, half milk', 200, 'chai'),
  std('drink', 'tea_milk_sugar', 'Tea with milk and sugar', [46, 1.6, 1.6, 6.4], '1 cup, 2 teaspoons sugar', 200, 'chai'),

  std('ingredient', 'olive_oil', 'Olive oil', [884, 0, 100, 0], '1 tablespoon', 14, 'cooking oil tel'),
  std('ingredient', 'ghee', 'Ghee', [876, 0.3, 99.5, 0], '1 tablespoon', 13, 'desi'),
  std('ingredient', 'butter', 'Butter', [717, 0.9, 81.1, 0.1], '1 tablespoon', 14, 'makhan'),
  std('ingredient', 'sugar', 'Sugar', [387, 0, 0, 100], '1 teaspoon', 4, 'cheeni'),

  // The AI for meals only gets the first 60 foods, so the everyday ones above come first and the cooked dishes next.
  usda('dish', 'chicken_curry', 'Chicken curry, light gravy', [107, 6.5, 6.5, 6.5], '1 bowl', 240, 'murgh salan shorba'),
  usda('dish', 'beef_curry', 'Beef curry, light gravy', [113, 7.6, 6.6, 6.5], '1 bowl', 240, 'gosht salan shorba aloo gosht'),
  usda('dish', 'fish_curry', 'Fish curry', [93, 4.9, 5.4, 6.7], '1 bowl', 240, 'machli salan'),
  usda('dish', 'dal', 'Daal, cooked with oil', [145, 8.6, 4.3, 19.2], '1 bowl', 200, 'dal lentils masoor moong tarka'),
  usda('dish', 'chole', 'Chickpeas, cooked with oil', [211, 8.2, 8.9, 25.5], '1 bowl', 200, 'chole chana masala cholay'),
  usda('dish', 'beans_oil', 'Beans, cooked with oil', [189, 8.3, 7.1, 23.8], '1 bowl', 200, 'rajma lobia'),
  usda('dish', 'meat_biryani', 'Meat biryani', [145, 8.5, 6.8, 12.2], '1 plate', 300, 'beef mutton rice chawal'),
  usda('dish', 'vegetable_biryani', 'Vegetable biryani', [109, 1.9, 3.2, 17.9], '1 plate', 300, 'sabzi rice chawal pulao'),
  usda('dish', 'chicken_kebab', 'Chicken pieces and vegetables, grilled', [104, 13, 3.7, 5.1], '2 skewers', 200, 'shashlik tikka boti kebab kabab'),
  usda('dish', 'beef_kebab', 'Beef pieces and vegetables, grilled', [122, 14.8, 4.9, 5.1], '2 skewers', 200, 'shashlik tikka boti kebab kabab'),
  usda('dish', 'gobi', 'Cauliflower, cooked with oil', [52, 1.9, 3.3, 5], '1 bowl', 150, 'gobi sabzi phool'),
  usda('dish', 'band_gobi', 'Cabbage, cooked with oil', [58, 1, 3.3, 6.4], '1 bowl', 150, 'band gobi sabzi'),
  usda('dish', 'baingan', 'Eggplant, cooked with oil', [51, 1, 2.9, 6.1], '1 bowl', 150, 'baingan aubergine bharta sabzi'),
  usda('dish', 'matar', 'Green peas, cooked with oil', [109, 5.5, 3.4, 14.6], '1 bowl', 150, 'matar sabzi'),
  usda('dish', 'gajar', 'Carrots, cooked with oil', [76, 0.9, 3.4, 10.4], '1 bowl', 150, 'gajar sabzi'),
  usda('dish', 'mixed_vegetables', 'Mixed vegetables, cooked with oil', [89, 2.8, 3, 12.7], '1 bowl', 150, 'mix sabzi'),
  usda('dish', 'omelette_oil', 'Omelette or scrambled egg, with oil', [192, 11.6, 15.8, 0.9], '2 eggs', 110, 'anda omelet'),
  usda('dish', 'beef_broccoli', 'Beef and broccoli', [160, 10.4, 10.6, 5.1], '1 bowl', 217, 'chinese'),
  usda('dish', 'chow_mein', 'Chow mein with meat', [134, 10.4, 5.6, 11.2], '1 plate', 300, 'chinese noodles'),

  usda('grain', 'roti_oil', 'Roti, with oil or ghee', [299, 7.8, 9.2, 46.1], '1 roti', 60, 'chapati chapatti phulka'),
  usda('grain', 'puri', 'Puri', [409, 6.8, 24.9, 39.2], '1 puri', 40, 'poori halwa'),
  usda('grain', 'pita', 'Pita bread', [275, 9.1, 1.2, 55.7], '1 pita', 60, 'shawarma khubz'),
  usda('grain', 'french_bread', 'French bread', [272, 10.8, 2.4, 51.9], '1 slice', 50, 'baguette'),
  usda('grain', 'bagel', 'Bagel', [264, 10.6, 1.3, 52.4], '1 bagel', 100),
  usda('grain', 'croissant', 'Croissant', [406, 8.2, 21, 45.8], '1 croissant', 57),
  usda('grain', 'french_toast', 'French toast', [273, 10.4, 11.4, 32.3], '1 slice', 65, 'meetha toast'),
  usda('grain', 'corn_flakes', 'Corn flakes, dry', [365, 6.4, 1.6, 79.5], '1 bowl, dry', 30, 'cereal'),
  usda('grain', 'granola', 'Granola', [420, 9.8, 13, 67.4], '1 small bowl', 60, 'muesli cereal'),
  usda('grain', 'couscous', 'Couscous, cooked', [111, 3.8, 0.2, 23.1], '1 cup', 157),
  usda('grain', 'corn_cooked', 'Corn, cooked', [86, 3.3, 1.4, 18.6], '1 cob', 90, 'bhutta makai challi'),
  std('grain', 'pasta', 'Pasta, boiled', [158, 5.8, 0.9, 30.9], '1 cup cooked', 140, 'macaroni spaghetti'),

  usda('protein', 'chicken_drumstick', 'Chicken drumstick, roasted, no skin', [172, 27.7, 6.8, 0], '1 drumstick', 50, 'murgh leg'),
  usda('protein', 'goat', 'Goat meat, cooked', [142, 26.9, 3, 0], '1 small bowl', 100, 'mutton bakra gosht'),
  usda('protein', 'beef_roast', 'Beef, roasted', [206, 29.1, 9.7, 0], '1 piece', 100, 'gosht'),
  usda('protein', 'beef_steak', 'Beef steak', [229, 27, 12.9, 0], '1 steak', 170),
  usda('protein', 'fried_fish', 'Fish, fried in batter', [227, 15.3, 13, 11.7], '1 fillet', 120, 'machli'),
  std('protein', 'salmon', 'Salmon, cooked', [206, 22.1, 12.4, 0], '1 fillet', 120, 'fish machli'),
  std('protein', 'prawns', 'Prawns, cooked', [99, 24, 0.3, 0.2], '1 small bowl', 100, 'shrimp jheenga'),

  usda('dairy', 'buttermilk', 'Buttermilk', [43, 3.5, 1.1, 4.8], '1 glass', 250, 'lassi chaas'),
  usda('dairy', 'cheddar', 'Cheddar cheese', [409, 23.3, 34, 2.4], '1 slice', 28),
  usda('dairy', 'mozzarella', 'Mozzarella cheese', [296, 23.7, 20.4, 4.4], '1 slice', 28, 'pizza cheese'),
  usda('dairy', 'cheese_slice', 'Cheese slice', [340, 16.8, 27.2, 7.2], '1 slice', 20, 'burger processed'),
  usda('dairy', 'cottage_cheese', 'Cottage cheese, low fat', [82, 11, 2.3, 4.3], '1 small bowl', 110),
  usda('dairy', 'feta', 'Feta cheese', [273, 19.7, 19.1, 5.6], '1 piece', 30),
  usda('dairy', 'chocolate_milk', 'Chocolate milk', [65, 3.4, 0.8, 11], '1 glass', 250),
  std('dairy', 'low_fat_milk', 'Low fat milk, 1 percent', [42, 3.4, 1, 5], '1 glass', 250, 'doodh'),
  std('dairy', 'skim_milk', 'Skimmed milk', [34, 3.4, 0.1, 5], '1 glass', 250, 'doodh fat free'),

  usda('fruit', 'apricot', 'Apricot', [48, 1.4, 0.4, 11.1], '1 apricot', 35, 'khubani'),
  usda('fruit', 'avocado', 'Avocado', [160, 2, 14.7, 8.5], 'half', 75),
  usda('fruit', 'blueberries', 'Blueberries', [64, 0.7, 0.3, 14.6], '1 small bowl', 75),
  usda('fruit', 'cherries', 'Cherries', [71, 1, 0.2, 16.2], '1 small bowl', 100),
  usda('fruit', 'melon', 'Melon, orange', [38, 0.8, 0.2, 8.2], '1 cup, cubes', 160, 'kharbooza cantaloupe'),
  usda('fruit', 'fig_dried', 'Fig, dried', [277, 3.3, 0.9, 63.9], '1 fig', 8, 'anjeer'),
  usda('fruit', 'apricot_dried', 'Apricot, dried', [241, 3.4, 0.5, 62.6], '1 small handful', 30, 'khushk khubani'),
  std('fruit', 'grapes', 'Grapes', [69, 0.7, 0.2, 18.1], '1 small bowl', 100, 'angoor'),
  std('fruit', 'watermelon', 'Watermelon', [30, 0.6, 0.2, 7.6], '2 cups, cubes', 300, 'tarbooz'),
  std('fruit', 'strawberries', 'Strawberries', [32, 0.7, 0.3, 7.7], '1 small bowl', 150),
  std('fruit', 'guava', 'Guava', [68, 2.6, 1, 14.3], '1 medium', 100, 'amrood'),
  std('fruit', 'papaya', 'Papaya', [43, 0.5, 0.3, 10.8], '1 cup, cubes', 145, 'papita'),
  std('fruit', 'pear', 'Pear', [57, 0.4, 0.1, 15.2], '1 medium', 178, 'nashpati'),
  std('fruit', 'peach', 'Peach', [39, 0.9, 0.3, 9.5], '1 medium', 150, 'aaroo'),
  std('fruit', 'pineapple', 'Pineapple', [50, 0.5, 0.1, 13.1], '1 cup, pieces', 165, 'ananas'),
  std('fruit', 'pomegranate', 'Pomegranate seeds', [83, 1.7, 1.2, 18.7], '1 small bowl', 87, 'anaar'),
  std('fruit', 'raisins', 'Raisins', [299, 3.1, 0.5, 79.2], '1 small handful', 30, 'kishmish'),

  usda('vegetable', 'broccoli', 'Broccoli, cooked, no oil', [41, 2.7, 0.3, 6.5], '1 bowl', 150),
  usda('vegetable', 'carrot', 'Carrot, raw', [44, 0.9, 0.2, 9.7], '1 medium', 61, 'gajar salad'),
  usda('vegetable', 'cabbage', 'Cabbage, raw', [31, 1, 0.2, 6.4], '1 small bowl', 70, 'band gobi salad'),
  usda('vegetable', 'beetroot', 'Beetroot, cooked, no oil', [45, 1.7, 0.2, 9.9], '1 small bowl', 85, 'chukandar'),
  usda('vegetable', 'coleslaw', 'Coleslaw', [117, 0.9, 8, 10.4], '1 small bowl', 100, 'salad'),
  std('vegetable', 'tomato', 'Tomato', [18, 0.9, 0.2, 3.9], '1 medium', 123, 'tamatar salad'),
  std('vegetable', 'onion', 'Onion, raw', [40, 1.1, 0.1, 9.3], 'half', 55, 'pyaz salad'),

  usda('nuts', 'cashews', 'Cashews', [574, 15.3, 46.4, 32.7], '1 handful', 30, 'kaju'),
  usda('nuts', 'chia', 'Chia seeds', [486, 16.5, 30.7, 42.1], '1 tablespoon', 12),
  usda('nuts', 'flax', 'Flax seeds', [545, 18, 37.3, 34.4], '1 tablespoon', 10, 'alsi'),
  std('nuts', 'walnuts', 'Walnuts', [654, 15.2, 65.2, 13.7], '1 handful', 30, 'akhrot'),
  std('nuts', 'pistachios', 'Pistachios', [560, 20.2, 45.3, 27.2], '1 handful', 30, 'pista'),

  usda('drink', 'coffee_black', 'Coffee, black', [1, 0.1, 0, 0], '1 cup', 240),
  usda('drink', 'cappuccino', 'Cappuccino, no sugar', [27, 1.7, 1, 2.8], '1 cup', 240, 'coffee'),
  usda('drink', 'coconut_water', 'Coconut water', [18, 0.2, 0, 4.2], '1 glass', 240, 'nariyal'),

  usda('fast', 'cheeseburger', 'Cheeseburger, small patty', [299, 16.4, 14.8, 24], '1 burger', 115, 'beef burger'),
  usda('fast', 'cheeseburger_large', 'Cheeseburger, large patty', [299, 18.7, 17.6, 15.3], '1 burger', 220, 'beef burger'),
  usda('fast', 'chicken_burger', 'Chicken burger, fried', [281, 12.2, 13.5, 27.5], '1 burger', 190, 'zinger sandwich'),
  usda('fast', 'fried_chicken', 'Fried chicken breast, with coating', [273, 19.3, 17, 10.7], '1 piece', 160, 'broast kfc'),
  usda('fast', 'chicken_wings', 'Chicken wings, fried', [323, 17.8, 21.3, 15], '6 wings', 150),
  usda('fast', 'club_sandwich', 'Club sandwich', [222, 15.1, 7.5, 23.1], '1 sandwich', 250),
  usda('fast', 'fish_burger', 'Fish burger, fried', [235, 14.5, 8.2, 25.7], '1 burger', 150, 'sandwich'),
  usda('fast', 'burrito', 'Chicken burrito with beans, rice and cheese', [209, 11.1, 6.5, 26], '1 burrito', 300, 'wrap roll'),
  usda('fast', 'spring_roll', 'Spring roll with chicken', [266, 7.6, 14.1, 27], '1 roll', 90, 'egg roll'),
  std('fast', 'french_fries', 'French fries', [312, 3.4, 14.7, 41.4], '1 medium', 117, 'chips finger'),
  std('fast', 'cheese_pizza', 'Pizza with cheese', [266, 11.4, 9.7, 33.3], '1 slice', 107, 'slice'),

  usda('snack', 'corn_chips', 'Corn chips', [535, 6.1, 33.1, 56.8], '1 small bag', 30, 'nachos crisps'),
  usda('snack', 'salt_crackers', 'Salted crackers', [418, 9.5, 8.6, 74], '5 crackers', 15, 'biscuits tuc'),
  usda('snack', 'butter_crackers', 'Butter crackers', [510, 6.6, 26.4, 61.3], '5 crackers', 16, 'biscuits'),
  std('snack', 'potato_chips', 'Potato crisps', [536, 7, 34.6, 52.9], '1 small bag', 28, 'chips lays'),

  usda('sweet', 'apple_juice', 'Apple juice', [48, 0.1, 0.2, 11.3], '1 glass', 250, 'saib seb'),
  usda('sweet', 'energy_drink', 'Energy drink', [43, 0.5, 0, 10.2], '1 can', 250, 'sting red bull'),
  usda('sweet', 'barfi', 'Barfi', [284, 5.4, 11.4, 40.4], '1 piece', 40, 'burfi mithai'),
  usda('sweet', 'custard', 'Custard', [97, 5.1, 3.6, 11], '1 bowl', 150),
  usda('sweet', 'cake', 'Cake, with icing', [352, 2.8, 14.8, 53.6], '1 slice', 90, 'cupcake birthday'),
  usda('sweet', 'cake_plain', 'Cake, plain', [310, 4.4, 12.8, 44.4], '1 slice', 70, 'tea cake'),
  usda('sweet', 'cookie', 'Chocolate chip cookie', [492, 5.1, 24.7, 65.4], '1 cookie', 15, 'biscuit'),
  usda('sweet', 'sandwich_cookie', 'Cream biscuit, chocolate', [464, 5.2, 19.1, 71], '3 biscuits', 34, 'oreo cookie'),
  usda('sweet', 'sugar_cookie', 'Butter biscuit', [464, 5.3, 19.6, 67.3], '2 biscuits', 20, 'cookie'),
  usda('sweet', 'doughnut', 'Doughnut', [426, 5.5, 22.9, 49.5], '1 doughnut', 60, 'donut'),
  usda('sweet', 'milk_chocolate', 'Milk chocolate', [535, 7.7, 29.7, 59.4], '4 squares', 25, 'dairy milk'),
  usda('sweet', 'nutella', 'Chocolate hazelnut spread', [539, 5.4, 29.7, 62.4], '1 tablespoon', 18, 'nutella'),
  usda('sweet', 'frozen_yoghurt', 'Frozen yoghurt', [127, 3, 3.6, 21.6], '1 small cup', 100, 'yogurt'),
  usda('sweet', 'chutney_sweet', 'Sweet chutney', [246, 0.3, 0.1, 60.6], '1 tablespoon', 17, 'meethi'),
  std('sweet', 'cola', 'Cola', [42, 0, 0, 10.6], '1 can', 330, 'pepsi coke soft drink'),
  std('sweet', 'orange_juice', 'Orange juice', [45, 0.7, 0.2, 10.4], '1 glass', 250, 'malta kinnow'),
  std('sweet', 'ice_cream', 'Ice cream, vanilla', [207, 3.5, 11, 23.6], '1 small cup', 100),

  usda('ingredient', 'cream', 'Cream', [343, 2, 35.6, 3.8], '1 tablespoon', 15, 'malai'),
  usda('ingredient', 'cream_cheese', 'Cream cheese', [343, 5.8, 33.5, 4.6], '1 tablespoon', 15),
  std('ingredient', 'honey', 'Honey', [304, 0.3, 0, 82.4], '1 tablespoon', 21, 'shehad'),
  std('ingredient', 'ketchup', 'Ketchup', [101, 1, 0.1, 27.4], '1 tablespoon', 17, 'sauce'),
  std('ingredient', 'mayonnaise', 'Mayonnaise', [680, 1, 74.9, 0.6], '1 tablespoon', 14, 'mayo'),
]
