export interface CityOption {
  name: string;
  region: string;
  country: string;
  lat: number;
  lon: number;
  tzOffsetHours: number;
  tzLabel: string;
}

export const CITIES: CityOption[] = [
  // Core NCR & Required Cities (exact user-specified coordinates)
  { name: 'Greater Noida', region: 'Uttar Pradesh', country: 'India', lat: 28.47, lon: 77.50, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Noida', region: 'Uttar Pradesh', country: 'India', lat: 28.53, lon: 77.39, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Noida Sector 62', region: 'Uttar Pradesh', country: 'India', lat: 28.62, lon: 77.36, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'New Delhi', region: 'Delhi', country: 'India', lat: 28.61, lon: 77.20, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Delhi', region: 'Delhi', country: 'India', lat: 28.61, lon: 77.20, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Green Park Delhi', region: 'Delhi', country: 'India', lat: 28.56, lon: 77.21, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Gurugram', region: 'Haryana', country: 'India', lat: 28.45, lon: 77.02, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Faridabad', region: 'Haryana', country: 'India', lat: 28.40, lon: 77.31, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ghaziabad', region: 'Uttar Pradesh', country: 'India', lat: 28.66, lon: 77.45, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Lucknow', region: 'Uttar Pradesh', country: 'India', lat: 26.84, lon: 80.94, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Mumbai', region: 'Maharashtra', country: 'India', lat: 19.07, lon: 72.87, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Pune', region: 'Maharashtra', country: 'India', lat: 18.52, lon: 73.85, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jaipur', region: 'Rajasthan', country: 'India', lat: 26.91, lon: 75.78, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Indore', region: 'Madhya Pradesh', country: 'India', lat: 22.71, lon: 75.85, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ahmedabad', region: 'Gujarat', country: 'India', lat: 23.02, lon: 72.57, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Surat', region: 'Gujarat', country: 'India', lat: 21.17, lon: 72.83, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kolkata', region: 'West Bengal', country: 'India', lat: 22.57, lon: 88.36, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Chennai', region: 'Tamil Nadu', country: 'India', lat: 13.08, lon: 80.27, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bengaluru', region: 'Karnataka', country: 'India', lat: 12.97, lon: 77.59, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Hyderabad', region: 'Telangana', country: 'India', lat: 17.38, lon: 78.48, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Patna', region: 'Bihar', country: 'India', lat: 25.59, lon: 85.13, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bhopal', region: 'Madhya Pradesh', country: 'India', lat: 23.25, lon: 77.41, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Chandigarh', region: 'Chandigarh', country: 'India', lat: 30.73, lon: 76.77, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Dehradun', region: 'Uttarakhand', country: 'India', lat: 30.31, lon: 78.03, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Uttar Pradesh & Uttarakhand
  { name: 'Agra', region: 'Uttar Pradesh', country: 'India', lat: 27.18, lon: 78.01, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kanpur', region: 'Uttar Pradesh', country: 'India', lat: 26.45, lon: 80.33, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Varanasi', region: 'Uttar Pradesh', country: 'India', lat: 25.32, lon: 82.97, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Prayagraj', region: 'Uttar Pradesh', country: 'India', lat: 25.44, lon: 81.85, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Meerut', region: 'Uttar Pradesh', country: 'India', lat: 28.98, lon: 77.71, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Mathura', region: 'Uttar Pradesh', country: 'India', lat: 27.49, lon: 77.67, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Aligarh', region: 'Uttar Pradesh', country: 'India', lat: 27.90, lon: 78.08, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bareilly', region: 'Uttar Pradesh', country: 'India', lat: 28.37, lon: 79.43, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Moradabad', region: 'Uttar Pradesh', country: 'India', lat: 28.84, lon: 78.77, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Gorakhpur', region: 'Uttar Pradesh', country: 'India', lat: 26.76, lon: 83.37, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jhansi', region: 'Uttar Pradesh', country: 'India', lat: 25.45, lon: 78.57, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ayodhya', region: 'Uttar Pradesh', country: 'India', lat: 26.79, lon: 82.20, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Saharanpur', region: 'Uttar Pradesh', country: 'India', lat: 29.97, lon: 77.55, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Muzaffarnagar', region: 'Uttar Pradesh', country: 'India', lat: 29.47, lon: 77.71, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bulandshahr', region: 'Uttar Pradesh', country: 'India', lat: 28.41, lon: 77.85, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Hapur', region: 'Uttar Pradesh', country: 'India', lat: 28.73, lon: 77.78, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Haridwar', region: 'Uttarakhand', country: 'India', lat: 29.95, lon: 78.16, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Rishikesh', region: 'Uttarakhand', country: 'India', lat: 30.09, lon: 78.27, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Haldwani', region: 'Uttarakhand', country: 'India', lat: 29.22, lon: 79.51, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Roorkee', region: 'Uttarakhand', country: 'India', lat: 29.85, lon: 77.89, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Nainital', region: 'Uttarakhand', country: 'India', lat: 29.38, lon: 79.46, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Punjab, Haryana, Himachal, J&K
  { name: 'Amritsar', region: 'Punjab', country: 'India', lat: 31.63, lon: 74.87, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ludhiana', region: 'Punjab', country: 'India', lat: 30.90, lon: 75.86, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jalandhar', region: 'Punjab', country: 'India', lat: 31.33, lon: 75.58, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Patiala', region: 'Punjab', country: 'India', lat: 30.34, lon: 76.38, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bathinda', region: 'Punjab', country: 'India', lat: 30.21, lon: 74.95, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Mohali', region: 'Punjab', country: 'India', lat: 30.70, lon: 76.72, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Hisar', region: 'Haryana', country: 'India', lat: 29.15, lon: 75.72, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Rohtak', region: 'Haryana', country: 'India', lat: 28.90, lon: 76.61, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Karnal', region: 'Haryana', country: 'India', lat: 29.69, lon: 76.99, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Panipat', region: 'Haryana', country: 'India', lat: 29.39, lon: 76.96, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ambala', region: 'Haryana', country: 'India', lat: 30.38, lon: 76.78, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Sonipat', region: 'Haryana', country: 'India', lat: 28.99, lon: 77.02, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Panchkula', region: 'Haryana', country: 'India', lat: 30.69, lon: 76.86, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Shimla', region: 'Himachal Pradesh', country: 'India', lat: 31.10, lon: 77.17, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Dharamshala', region: 'Himachal Pradesh', country: 'India', lat: 32.22, lon: 76.32, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jammu', region: 'Jammu & Kashmir', country: 'India', lat: 32.73, lon: 74.86, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Srinagar', region: 'Jammu & Kashmir', country: 'India', lat: 34.08, lon: 74.80, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Rajasthan
  { name: 'Jodhpur', region: 'Rajasthan', country: 'India', lat: 26.24, lon: 73.02, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Udaipur', region: 'Rajasthan', country: 'India', lat: 24.59, lon: 73.71, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kota', region: 'Rajasthan', country: 'India', lat: 25.21, lon: 75.86, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ajmer', region: 'Rajasthan', country: 'India', lat: 26.45, lon: 74.64, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bikaner', region: 'Rajasthan', country: 'India', lat: 28.02, lon: 73.31, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Alwar', region: 'Rajasthan', country: 'India', lat: 27.55, lon: 76.63, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bhilwara', region: 'Rajasthan', country: 'India', lat: 25.35, lon: 74.64, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Sikar', region: 'Rajasthan', country: 'India', lat: 27.61, lon: 75.14, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Madhya Pradesh & Chhattisgarh
  { name: 'Gwalior', region: 'Madhya Pradesh', country: 'India', lat: 26.22, lon: 78.18, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jabalpur', region: 'Madhya Pradesh', country: 'India', lat: 23.18, lon: 79.99, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ujjain', region: 'Madhya Pradesh', country: 'India', lat: 23.18, lon: 75.78, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Rewa', region: 'Madhya Pradesh', country: 'India', lat: 24.54, lon: 81.30, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Sagar', region: 'Madhya Pradesh', country: 'India', lat: 23.84, lon: 78.74, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Raipur', region: 'Chhattisgarh', country: 'India', lat: 21.25, lon: 81.63, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bilaspur', region: 'Chhattisgarh', country: 'India', lat: 22.08, lon: 82.14, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Durg', region: 'Chhattisgarh', country: 'India', lat: 21.19, lon: 81.28, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Bihar, Jharkhand, Odisha, West Bengal & North-East
  { name: 'Gaya', region: 'Bihar', country: 'India', lat: 24.80, lon: 85.00, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Muzaffarpur', region: 'Bihar', country: 'India', lat: 26.12, lon: 85.36, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bhagalpur', region: 'Bihar', country: 'India', lat: 25.24, lon: 86.98, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Darbhanga', region: 'Bihar', country: 'India', lat: 26.15, lon: 85.90, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Ranchi', region: 'Jharkhand', country: 'India', lat: 23.34, lon: 85.31, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jamshedpur', region: 'Jharkhand', country: 'India', lat: 22.80, lon: 86.20, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Dhanbad', region: 'Jharkhand', country: 'India', lat: 23.80, lon: 86.43, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bokaro', region: 'Jharkhand', country: 'India', lat: 23.67, lon: 86.15, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bhubaneswar', region: 'Odisha', country: 'India', lat: 20.30, lon: 85.82, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Cuttack', region: 'Odisha', country: 'India', lat: 20.46, lon: 85.88, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Rourkela', region: 'Odisha', country: 'India', lat: 22.26, lon: 84.85, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Puri', region: 'Odisha', country: 'India', lat: 19.81, lon: 85.83, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Siliguri', region: 'West Bengal', country: 'India', lat: 26.73, lon: 88.40, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Durgapur', region: 'West Bengal', country: 'India', lat: 23.52, lon: 87.31, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Asansol', region: 'West Bengal', country: 'India', lat: 23.67, lon: 86.95, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Howrah', region: 'West Bengal', country: 'India', lat: 22.59, lon: 88.26, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Guwahati', region: 'Assam', country: 'India', lat: 26.14, lon: 91.74, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Dibrugarh', region: 'Assam', country: 'India', lat: 27.47, lon: 94.91, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Shillong', region: 'Meghalaya', country: 'India', lat: 25.58, lon: 91.89, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Imphal', region: 'Manipur', country: 'India', lat: 24.82, lon: 93.94, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Agartala', region: 'Tripura', country: 'India', lat: 23.83, lon: 91.29, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Gangtok', region: 'Sikkim', country: 'India', lat: 27.33, lon: 88.61, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Maharashtra, Gujarat & Goa
  { name: 'Nagpur', region: 'Maharashtra', country: 'India', lat: 21.15, lon: 79.09, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Nashik', region: 'Maharashtra', country: 'India', lat: 20.00, lon: 73.79, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Chhatrapati Sambhajinagar', region: 'Maharashtra', country: 'India', lat: 19.88, lon: 75.34, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Thane', region: 'Maharashtra', country: 'India', lat: 19.22, lon: 72.98, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Navi Mumbai', region: 'Maharashtra', country: 'India', lat: 19.03, lon: 73.03, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kalyan', region: 'Maharashtra', country: 'India', lat: 19.24, lon: 73.13, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Solapur', region: 'Maharashtra', country: 'India', lat: 17.66, lon: 75.91, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kolhapur', region: 'Maharashtra', country: 'India', lat: 16.71, lon: 74.24, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Amravati', region: 'Maharashtra', country: 'India', lat: 20.93, lon: 77.78, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Vadodara', region: 'Gujarat', country: 'India', lat: 22.31, lon: 73.18, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Rajkot', region: 'Gujarat', country: 'India', lat: 22.30, lon: 70.80, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Bhavnagar', region: 'Gujarat', country: 'India', lat: 21.76, lon: 72.15, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Jamnagar', region: 'Gujarat', country: 'India', lat: 22.47, lon: 70.06, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Gandhinagar', region: 'Gujarat', country: 'India', lat: 23.22, lon: 72.64, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Panaji', region: 'Goa', country: 'India', lat: 15.49, lon: 73.83, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // South India
  { name: 'Mysuru', region: 'Karnataka', country: 'India', lat: 12.30, lon: 76.64, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Mangaluru', region: 'Karnataka', country: 'India', lat: 12.91, lon: 74.86, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Hubballi', region: 'Karnataka', country: 'India', lat: 15.36, lon: 75.12, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Belagavi', region: 'Karnataka', country: 'India', lat: 15.85, lon: 74.50, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Visakhapatnam', region: 'Andhra Pradesh', country: 'India', lat: 17.69, lon: 83.22, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Vijayawada', region: 'Andhra Pradesh', country: 'India', lat: 16.51, lon: 80.65, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Tirupati', region: 'Andhra Pradesh', country: 'India', lat: 13.63, lon: 79.42, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Guntur', region: 'Andhra Pradesh', country: 'India', lat: 16.31, lon: 80.44, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Warangal', region: 'Telangana', country: 'India', lat: 17.97, lon: 79.59, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Nizamabad', region: 'Telangana', country: 'India', lat: 18.67, lon: 78.09, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Coimbatore', region: 'Tamil Nadu', country: 'India', lat: 11.02, lon: 76.96, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Madurai', region: 'Tamil Nadu', country: 'India', lat: 9.93, lon: 78.12, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Tiruchirappalli', region: 'Tamil Nadu', country: 'India', lat: 10.79, lon: 78.70, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Salem', region: 'Tamil Nadu', country: 'India', lat: 11.66, lon: 78.15, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Vellore', region: 'Tamil Nadu', country: 'India', lat: 12.92, lon: 79.13, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kochi', region: 'Kerala', country: 'India', lat: 9.93, lon: 76.27, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Thiruvananthapuram', region: 'Kerala', country: 'India', lat: 8.52, lon: 76.94, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Kozhikode', region: 'Kerala', country: 'India', lat: 11.26, lon: 75.78, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Thrissur', region: 'Kerala', country: 'India', lat: 10.53, lon: 76.21, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },
  { name: 'Puducherry', region: 'Puducherry', country: 'India', lat: 11.94, lon: 79.81, tzOffsetHours: 5.5, tzLabel: 'IST (+05:30)' },

  // Global NRI Hubs
  { name: 'Dubai', region: 'UAE', country: 'UAE', lat: 25.20, lon: 55.27, tzOffsetHours: 4.0, tzLabel: 'GST (+04:00)' },
  { name: 'Singapore', region: 'Singapore', country: 'Singapore', lat: 1.35, lon: 103.82, tzOffsetHours: 8.0, tzLabel: 'SGT (+08:00)' },
  { name: 'London', region: 'United Kingdom', country: 'UK', lat: 51.51, lon: -0.13, tzOffsetHours: 0.0, tzLabel: 'GMT (+00:00)' },
  { name: 'New York', region: 'New York', country: 'USA', lat: 40.71, lon: -74.01, tzOffsetHours: -5.0, tzLabel: 'EST (-05:00)' },
  { name: 'San Francisco', region: 'California', country: 'USA', lat: 37.77, lon: -122.42, tzOffsetHours: -8.0, tzLabel: 'PST (-08:00)' },
  { name: 'Greenville', region: 'South Carolina', country: 'USA', lat: 34.85, lon: -82.39, tzOffsetHours: -5.0, tzLabel: 'EST (-05:00)' },
  { name: 'Toronto', region: 'Ontario', country: 'Canada', lat: 43.65, lon: -79.38, tzOffsetHours: -5.0, tzLabel: 'EST (-05:00)' },
  { name: 'Sydney', region: 'New South Wales', country: 'Australia', lat: -33.87, lon: 151.21, tzOffsetHours: 10.0, tzLabel: 'AEST (+10:00)' },
];

export function formatCityFullLabel(city: CityOption): string {
  if (city.region === city.country) {
    return `${city.name}, ${city.country}`;
  }
  return `${city.name}, ${city.region}, ${city.country}`;
}

export function filterCitiesByQuery(query: string): CityOption[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const startsWithName: CityOption[] = [];
  const containsName: CityOption[] = [];
  const containsRegion: CityOption[] = [];

  for (const c of CITIES) {
    const nameLower = c.name.toLowerCase();
    const fullLower = formatCityFullLabel(c).toLowerCase();
    if (nameLower.startsWith(q)) {
      startsWithName.push(c);
    } else if (nameLower.includes(q)) {
      containsName.push(c);
    } else if (fullLower.includes(q)) {
      containsRegion.push(c);
    }
  }
  return [...startsWithName, ...containsName, ...containsRegion];
}

export function findExactCityFromSaved(
  birthPlace: string,
  lat: number,
  lon: number,
  tzOffset: number
): CityOption | null {
  const clean = birthPlace.trim();
  if (!clean) return null;
  const parts = clean.split(',').map((p) => p.trim());
  const primaryName = parts[0]?.toLowerCase() || '';

  const exactMatch = CITIES.find((c) => c.name.toLowerCase() === primaryName);
  if (exactMatch) return exactMatch;

  return {
    name: parts[0] || clean,
    region: parts[1] || 'India',
    country: parts[2] || 'India',
    lat: Number.isFinite(lat) ? lat : 28.61,
    lon: Number.isFinite(lon) ? lon : 77.2,
    tzOffsetHours: Number.isFinite(tzOffset) ? tzOffset : 5.5,
    tzLabel:
      tzOffset === 5.5
        ? 'IST (+05:30)'
        : `UTC${tzOffset >= 0 ? '+' : ''}${tzOffset}`,
  };
}
