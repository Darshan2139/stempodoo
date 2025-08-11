# 🚀 Frontend Setup Guide for Replit

## 🎯 **Complete React Frontend for Rental Management System**

This guide will help you create a professional React frontend using Replit for your rental management backend.

---

## 📋 **Backend API Overview**

Your backend provides these API endpoints:

### 🔐 **Authentication APIs**
```
POST /api/auth/register     - User registration (default: customer role)
POST /api/auth/login        - User login  
POST /api/auth/logout       - User logout
GET  /api/auth/profile      - Get user profile
PUT  /api/auth/profile      - Update profile
POST /api/auth/forgot       - Forgot password
POST /api/auth/reset        - Reset password
```

## 👥 **User Roles**
- **Customer**: Browse products, create rentals, manage their bookings
- **End User**: Business operator with full system management access

### 🛍️ **Product APIs**
```
GET    /api/products        - Get all products
GET    /api/products/:id    - Get single product
POST   /api/products        - Create product (admin)
PUT    /api/products/:id    - Update product (admin)
DELETE /api/products/:id    - Delete product (admin)
GET    /api/products/search - Search products
GET    /api/products/filter - Filter by category/price
```

### 🏠 **Rental APIs**
```
POST   /api/rentals         - Create rental booking
GET    /api/rentals         - Get user rentals
GET    /api/rentals/:id     - Get rental details
PUT    /api/rentals/:id     - Update rental status
DELETE /api/rentals/:id     - Cancel rental
```

### 💳 **Payment APIs**
```
POST   /api/payments/create-order  - Create Razorpay order
POST   /api/payments/verify        - Verify payment
GET    /api/payments/history       - Payment history
POST   /api/payments/refund        - Refund payment
```

### 📊 **Dashboard APIs**
```
GET    /api/dashboard/stats        - Dashboard statistics
GET    /api/dashboard/recent       - Recent activities
GET    /api/dashboard/revenue      - Revenue analytics
```

---

## 🎨 **Frontend Tech Stack**

### **Core Technologies**
- **React 18** - Modern React with hooks
- **React Router v6** - Navigation and routing
- **Axios** - API communication
- **Context API** - State management

### **UI Framework** 
- **Material-UI (MUI)** or **Chakra UI** - Professional components
- **React Hook Form** - Form handling
- **React Query** - Server state management

### **Additional Libraries**
- **React Toastify** - Notifications
- **Date-fns** - Date handling
- **React Image Gallery** - Product galleries
- **Chart.js** - Analytics charts

---

## 🔧 **Replit Setup Instructions**

### **Step 1: Create New Repl**
1. Go to [replit.com](https://replit.com)
2. Click "Create Repl"
3. Choose "React JavaScript" template
4. Name it: `rental-management-frontend`

### **Step 2: Install Dependencies**
```bash
npm install @mui/material @emotion/react @emotion/styled @mui/icons-material
npm install @mui/x-date-pickers axios react-router-dom
npm install react-hook-form react-query react-toastify
npm install date-fns chart.js react-chartjs-2
```

### **Step 3: Environment Configuration**
Create `.env` file:
```env
REACT_APP_API_URL=YOUR_BACKEND_URL
REACT_APP_RAZORPAY_KEY_ID=rzp_test_4QjuyHe6sBhG9a
REACT_APP_CLOUDINARY_CLOUD_NAME=ddljrgyvx
```

---

## 📁 **Frontend Project Structure**

```
src/
├── components/           # Reusable UI components
│   ├── common/          # Common components
│   │   ├── Header.jsx
│   │   ├── Footer.jsx
│   │   ├── Loading.jsx
│   │   └── ErrorBoundary.jsx
│   ├── auth/            # Authentication components
│   │   ├── LoginForm.jsx
│   │   ├── RegisterForm.jsx
│   │   └── ProfileForm.jsx
│   ├── products/        # Product components
│   │   ├── ProductCard.jsx
│   │   ├── ProductGrid.jsx
│   │   ├── ProductDetail.jsx
│   │   └── ProductFilter.jsx
│   ├── rentals/         # Rental components
│   │   ├── RentalForm.jsx
│   │   ├── RentalCard.jsx
│   │   └── RentalHistory.jsx
│   └── dashboard/       # Dashboard components
│       ├── StatsCard.jsx
│       ├── RevenueChart.jsx
│       └── RecentActivity.jsx
├── pages/               # Page components
│   ├── HomePage.jsx
│   ├── ProductsPage.jsx
│   ├── ProductDetailPage.jsx
│   ├── RentalsPage.jsx
│   ├── DashboardPage.jsx
│   ├── ProfilePage.jsx
│   └── AuthPage.jsx
├── contexts/            # React contexts
│   ├── AuthContext.jsx
│   ├── CartContext.jsx
│   └── ThemeContext.jsx
├── hooks/               # Custom hooks
│   ├── useAuth.js
│   ├── useApi.js
│   └── useLocalStorage.js
├── services/            # API services
│   ├── api.js          # Axios configuration
│   ├── authService.js  # Authentication APIs
│   ├── productService.js # Product APIs
│   └── rentalService.js  # Rental APIs
├── utils/               # Utility functions
│   ├── constants.js
│   ├── helpers.js
│   └── validators.js
├── styles/              # CSS/Theme files
│   ├── theme.js        # MUI theme
│   └── global.css      # Global styles
├── App.jsx             # Main app component
└── index.js            # Entry point
```

---

## 🎯 **Key Frontend Features to Implement**

### 🏠 **Home Page**
- Hero section with rental service showcase
- Featured products carousel
- Category grid
- Testimonials and reviews
- Call-to-action sections

### 🛍️ **Product Catalog**
- Grid/list view toggle
- Advanced filtering (category, price, availability)
- Search functionality
- Sorting options
- Product cards with images and pricing

### 📱 **Product Detail**
- Image gallery with zoom
- Product specifications
- Availability calendar
- Rental pricing calculator
- Related products
- Customer reviews

### 🛒 **Rental Booking**
- Multi-step booking form
- Date range picker
- Quantity selection
- Pricing calculation
- Customer details form
- Payment integration

### 💳 **Payment Integration**
- Razorpay payment gateway
- Multiple payment methods
- Payment confirmation
- Receipt generation
- Payment history

### 👤 **User Dashboard**
- Profile management
- Rental history
- Active bookings
- Payment history
- Wishlist/favorites

### 📊 **Admin Dashboard**
- Sales analytics
- Revenue charts
- Product management
- User management
- Rental status tracking

---

## 🔗 **API Integration Code Samples**

### **API Service Setup**
```javascript
// services/api.js
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL;

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Add auth token to requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export default api;
```

### **Authentication Service**
```javascript
// services/authService.js
import api from './api';

export const authService = {
  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password });
    const { token, user } = response.data;
    localStorage.setItem('token', token);
    return { token, user };
  },

  register: async (userData) => {
    const response = await api.post('/auth/register', userData);
    return response.data;
  },

  logout: () => {
    localStorage.removeItem('token');
    window.location.href = '/';
  },

  getProfile: async () => {
    const response = await api.get('/auth/profile');
    return response.data;
  }
};
```

### **Product Service**
```javascript
// services/productService.js
import api from './api';

export const productService = {
  getProducts: async (filters = {}) => {
    const response = await api.get('/products', { params: filters });
    return response.data;
  },

  getProduct: async (id) => {
    const response = await api.get(`/products/${id}`);
    return response.data;
  },

  searchProducts: async (query) => {
    const response = await api.get(`/products/search?q=${query}`);
    return response.data;
  }
};
```

---

## 🎨 **UI Component Examples**

### **Product Card Component**
```jsx
// components/products/ProductCard.jsx
import React from 'react';
import { Card, CardMedia, CardContent, Typography, Button, Chip } from '@mui/material';
import { useNavigate } from 'react-router-dom';

const ProductCard = ({ product }) => {
  const navigate = useNavigate();

  return (
    <Card sx={{ maxWidth: 345, margin: 1 }}>
      <CardMedia
        component="img"
        height="200"
        image={product.images[0]?.url || '/placeholder.jpg'}
        alt={product.name}
      />
      <CardContent>
        <Typography variant="h6" component="div">
          {product.name}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {product.description}
        </Typography>
        <Typography variant="h6" color="primary" sx={{ mt: 1 }}>
          ₹{product.pricing.daily}/day
        </Typography>
        <Chip 
          label={product.status} 
          color={product.status === 'available' ? 'success' : 'warning'}
          size="small"
          sx={{ mt: 1 }}
        />
        <Button 
          variant="contained" 
          fullWidth 
          sx={{ mt: 2 }}
          onClick={() => navigate(`/products/${product._id}`)}
        >
          View Details
        </Button>
      </CardContent>
    </Card>
  );
};

export default ProductCard;
```

### **Rental Booking Form**
```jsx
// components/rentals/RentalForm.jsx
import React, { useState } from 'react';
import { 
  Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, Button, DatePicker, Typography 
} from '@mui/material';
import { useForm } from 'react-hook-form';

const RentalForm = ({ product, open, onClose, onSubmit }) => {
  const { register, handleSubmit, watch } = useForm();
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);

  const calculateTotal = () => {
    if (startDate && endDate) {
      const days = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24));
      return days * product.pricing.daily;
    }
    return 0;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Book Rental - {product.name}</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogContent>
          <DatePicker
            label="Start Date"
            value={startDate}
            onChange={setStartDate}
            renderInput={(params) => <TextField {...params} fullWidth margin="normal" />}
          />
          <DatePicker
            label="End Date"
            value={endDate}
            onChange={setEndDate}
            renderInput={(params) => <TextField {...params} fullWidth margin="normal" />}
          />
          <TextField
            {...register('quantity')}
            label="Quantity"
            type="number"
            defaultValue={1}
            fullWidth
            margin="normal"
          />
          <Typography variant="h6" sx={{ mt: 2 }}>
            Total: ₹{calculateTotal()}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Confirm Booking
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};

export default RentalForm;
```

---

## 🚀 **Deployment Configuration**

### **Replit Configuration**
Create `.replit` file:
```toml
run = "npm start"
entrypoint = "src/index.js"
hidden = [".config"]

[languages]
  [languages.javascript]
    pattern = "**/{*.js,*.jsx,*.ts,*.tsx,*.json}"

[nix]
  channel = "stable-21_11"

[env]
  XDG_CONFIG_HOME = "$REPL_HOME/.config"

[packager]
  language = "nodejs"
  features = ["packageSearch", "guessImports"]

[packager.features.packageSearch]
  enabled = true

[packager.features.guessImports]
  enabled = true
```

### **Package.json Scripts**
```json
{
  "scripts": {
    "start": "react-scripts start",
    "build": "react-scripts build",
    "test": "react-scripts test",
    "eject": "react-scripts eject"
  }
}
```

---

## 📱 **Mobile Responsiveness**

### **Material-UI Breakpoints**
```javascript
// styles/theme.js
import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 900,
      lg: 1200,
      xl: 1536,
    },
  },
  

export default theme;
```

---

## 🔧 **Development Tips**

### **1. State Management**
- Use React Context for global state (auth, cart)
- Use local state for component-specific data
- Consider Redux Toolkit for complex state

### **2. Error Handling**
- Implement global error boundary
- Show user-friendly error messages
- Log errors for debugging

### **3. Performance**
- Use React.memo for expensive components
- Implement lazy loading for routes
- Optimize images with Cloudinary transforms

### **4. Testing**
- Write unit tests for utility functions
- Test user interactions with React Testing Library
- Mock API calls for consistent testing

---

## 🚀 **Getting Started Checklist**

- [ ] Create Replit project
- [ ] Install dependencies
- [ ] Set up environment variables
- [ ] Create project structure
- [ ] Implement authentication
- [ ] Build product catalog
- [ ] Create rental booking flow
- [ ] Integrate payments
- [ ] Add responsive design
- [ ] Test all features
- [ ] Deploy to production

---

## 📞 **Backend Connection**

Your backend is running at:
- **Local**: `http://localhost:5000`
- **Production**: Update `.env` with your deployed URL

The backend provides:
- ✅ JWT authentication
- ✅ MongoDB database
- ✅ File uploads (Cloudinary)
- ✅ Payment processing (Razorpay)
- ✅ Email notifications
- ✅ Full REST API

---

## 🎉 **Success!**

Following this guide will give you a **professional, full-featured rental management frontend** that perfectly integrates with your backend!

**Your rental management system will have:**
- 🎨 Modern, responsive UI
- 🔐 Secure authentication 
- 🛍️ Complete product catalog
- 📱 Mobile-first design
- 💳 Integrated payments
- 📊 Analytics dashboard
- ⚡ Real-time updates

**Happy coding!** 🚀✨