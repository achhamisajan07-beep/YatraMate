// Sample routes and stop order. Coordinates and fares are approximate, not real service data.

var places = [
  { name: "Balkhu", lat: 27.6840, lng: 85.3013 },
  { name: "Bhaktapur", lat: 27.6710, lng: 85.4298 },
  { name: "Boudha", lat: 27.7215, lng: 85.3620 },
  { name: "Chabahil", lat: 27.7195, lng: 85.3470 },
  { name: "Gongabu", lat: 27.7350, lng: 85.3130 },
  { name: "Kalanki", lat: 27.6933, lng: 85.2812 },
  { name: "Kalimati", lat: 27.6987, lng: 85.3012 },
  { name: "Kirtipur", lat: 27.6788, lng: 85.2778 },
  { name: "Koteshwor", lat: 27.6780, lng: 85.3490 },
  { name: "Kupondole", lat: 27.6860, lng: 85.3175 },
  { name: "Lagankhel", lat: 27.6667, lng: 85.3223 },
  { name: "Maitighar", lat: 27.6937, lng: 85.3215 },
  { name: "New Baneshwor", lat: 27.6888, lng: 85.3420 },
  { name: "Patan Dhoka", lat: 27.6735, lng: 85.3190 },
  { name: "Ratnapark", lat: 27.7060, lng: 85.3150 },
  { name: "Suryabinayak", lat: 27.6640, lng: 85.4020 },
  { name: "Swayambhu", lat: 27.7149, lng: 85.2905 },
  { name: "Thamel", lat: 27.7150, lng: 85.3123 },
  { name: "Tripureshwor", lat: 27.6945, lng: 85.3125 }
];

// Estimation settings for each vehicle type (all sample values)
var vehicleInfo = {
  "Local Bus":    { baseFare: 10, perKm: 1.5 },
  "Micro Bus":    { baseFare: 15, perKm: 2.0 },
  "Electric Bus": { baseFare: 20, perKm: 2.5 }
};

// Road distance is longer than a straight line, so we multiply by this number
var roadFactor = 1.3;

var routes = [
  { id: 1, routeName: "Kalanki - Ratnapark", vehicleType: "Local Bus", busName: "Sample Bus 1", comfort: "Low", stops: ["Kalanki", "Balkhu", "Kalimati", "Tripureshwor", "Ratnapark"] },
  { id: 2, routeName: "Ratnapark - Bhaktapur", vehicleType: "Local Bus", busName: "Sample Bus 2", comfort: "Low", stops: ["Ratnapark", "Maitighar", "New Baneshwor", "Koteshwor", "Bhaktapur"] },
  { id: 3, routeName: "Lagankhel - Thamel", vehicleType: "Micro Bus", busName: "Sample Micro 3", comfort: "Medium", stops: ["Lagankhel", "Patan Dhoka", "Kupondole", "Maitighar", "Ratnapark", "Thamel"] },
  { id: 4, routeName: "Kalanki - Koteshwor", vehicleType: "Micro Bus", busName: "Sample Micro 4", comfort: "Medium", stops: ["Kalanki", "Balkhu", "Kalimati", "Tripureshwor", "Maitighar", "New Baneshwor", "Koteshwor"] },
  { id: 5, routeName: "Kalanki - Boudha", vehicleType: "Electric Bus", busName: "Sample Electric 5", comfort: "High", stops: ["Kalanki", "Kalimati", "Ratnapark", "Chabahil", "Boudha"] },
  { id: 6, routeName: "Gongabu - New Baneshwor", vehicleType: "Micro Bus", busName: "Sample Micro 6", comfort: "Medium", stops: ["Gongabu", "Thamel", "Ratnapark", "Maitighar", "New Baneshwor"] },
  { id: 7, routeName: "Swayambhu - Ratnapark", vehicleType: "Local Bus", busName: "Sample Bus 7", comfort: "Low", stops: ["Swayambhu", "Thamel", "Ratnapark"] },
  { id: 8, routeName: "Kirtipur - Ratnapark", vehicleType: "Local Bus", busName: "Sample Bus 8", comfort: "Low", stops: ["Kirtipur", "Balkhu", "Kalimati", "Tripureshwor", "Ratnapark"] },
  { id: 9, routeName: "Ratnapark - Bhaktapur", vehicleType: "Electric Bus", busName: "Sample Electric 9", comfort: "High", stops: ["Ratnapark", "Maitighar", "New Baneshwor", "Koteshwor", "Suryabinayak", "Bhaktapur"] }
];
