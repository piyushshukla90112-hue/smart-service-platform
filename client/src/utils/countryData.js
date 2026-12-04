import { formatPrice } from './currencyFormatter';

export const COUNTRIES = [
  {
    code: 'IN',
    name: 'India',
    dialCode: '+91',
    currency: 'INR',
    symbol: '₹',
    cities: ['All Cities', 'Mumbai', 'Delhi', 'Bengaluru', 'Pune', 'Hyderabad', 'Chennai', 'Kolkata'],
  },
];

export const INDIAN_CITIES = ['Mumbai', 'Delhi', 'Bengaluru', 'Pune', 'Hyderabad', 'Chennai', 'Kolkata'];

export const getCountryByCodeOrName = (val) => {
  if (!val) return COUNTRIES[0];
  return (
    COUNTRIES.find((c) => c.code === val || c.name.toLowerCase() === val.toLowerCase()) || COUNTRIES[0]
  );
};

// All prices are formatted uniformly via the central INR currency helper
export const formatCurrency = (amount) => formatPrice(amount);

export const validateGmailSyntax = (email) => {
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!email) return 'Email is required';
  if (!emailRegex.test(email)) return 'Invalid email address format';

  if (email.toLowerCase().endsWith('@gmail.com')) {
    const username = email.split('@')[0];
    if (username.length < 6 || username.length > 30) {
      return 'Gmail username must be between 6 and 30 characters long';
    }
    if (!/^[a-zA-Z0-9.]+$/.test(username)) {
      return 'Gmail username can only contain letters, numbers, and periods (.)';
    }
    if (username.startsWith('.') || username.endsWith('.')) {
      return 'Gmail username cannot start or end with a period';
    }
    if (username.includes('..')) {
      return 'Gmail username cannot contain consecutive periods';
    }
  }
  return null;
};

export const validatePasswordStrength = (password) => {
  if (!password) return 'Password is required';
  if (password.length < 6) return 'Password must be at least 6 characters long';

  const specialCharRegex = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/;
  if (!specialCharRegex.test(password)) {
    return 'Password MUST contain at least one special character (e.g. @, #, $, %, !, &)';
  }
  return null;
};
