# Rental Management System Backend

A comprehensive rental management system built with the MERN stack, featuring complete rental workflows, payment processing, automated notifications, and advanced reporting capabilities.

## 🌟 Features

### Core Rental Features
- **Product Management**: Complete rental product catalog with images, specifications, and inventory tracking
- **Flexible Rental Periods**: Support for hourly, daily, weekly, and monthly rentals
- **Real-time Availability**: Calendar-based availability checking to prevent overbooking
- **Rental Orders**: Full rental workflow from quotation to return
- **Delivery Management**: Pickup and return scheduling with automated reminders

### Customer Management
- **User Registration & Authentication**: Secure JWT-based authentication
- **Customer Profiles**: Individual and corporate customer support
- **Customer Portal**: Self-service portal for order tracking and management

### Pricing & Billing
- **Flexible Pricelists**: Dynamic pricing based on duration, quantity, customer type
- **Automated Invoicing**: Generate invoices with customizable terms
- **Multiple Payment Methods**: Razorpay integration for online payments
- **Late Fee Management**: Automatic calculation and application of late charges

### Notifications & Communication
- **Automated Reminders**: Pickup, return, and overdue notifications
- **Email Templates**: Professional email notifications for all rental events
- **SMS Support**: Ready for SMS integration
- **Notification Scheduling**: Advanced scheduling and retry mechanisms

### Reports & Analytics
- **Revenue Analytics**: Comprehensive financial reporting
- **Product Performance**: Most rented products and utilization rates
- **Customer Analytics**: Customer behavior and rental patterns
- **Downloadable Reports**: Export reports in PDF, Excel, and CSV formats

### System Features
- **Role-based Access**: Customer, Staff, and Admin roles
- **File Upload**: Cloudinary integration for image and document management
- **Security**: Rate limiting, input validation, and data sanitization
- **Monitoring**: Health checks and error tracking
- **Scalability**: Optimized database queries and caching-ready architecture

## 🛠 Technology Stack

### Backend
- **Node.js**: Runtime environment
- **Express.js**: Web framework
- **MongoDB**: Database with Mongoose ODM
- **JWT**: Authentication and authorization

### Third-party Integrations
- **Razorpay**: Payment processing
- **Cloudinary**: Image and file storage
- **NodeMailer**: Email services
- **Node-cron**: Automated task scheduling

### Security & Monitoring
- **Helmet**: Security headers
- **Express Rate Limit**: API rate limiting
- **Express Validator**: Input validation
- **Morgan**: HTTP request logging
- **Compression**: Response compression

## 📋 Prerequisites

- Node.js (v16 or higher)
- MongoDB (v5.0 or higher)
- npm or yarn package manager

## 🚀 Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd rental-management-backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   ```bash
   cp .env.example .env
   ```
   
   Fill in your environment variables:
   ```env
   # Database
   MONGODB_URI=mongodb://localhost:27017/rental-management
   
   # JWT Configuration
   JWT_SECRET=your-super-secret-jwt-key-here
   JWT_EXPIRE=7d
   
   # Server
   PORT=5000
   NODE_ENV=development
   
   # Cloudinary
   CLOUDINARY_CLOUD_NAME=your-cloudinary-cloud-name
   CLOUDINARY_API_KEY=your-cloudinary-api-key
   CLOUDINARY_API_SECRET=your-cloudinary-api-secret
   
   # Razorpay
   RAZORPAY_KEY_ID=your-razorpay-key-id
   RAZORPAY_KEY_SECRET=your-razorpay-key-secret
   
   # Email
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=your-email@example.com
   EMAIL_PASS=your-app-password
   EMAIL_FROM=your-email@example.com
   
   # Frontend URL
   FRONTEND_URL=http://localhost:3000
   ```

4. **Start the server**
   ```bash
   # Development mode
   npm run dev
   
   # Production mode
   npm start
   ```

## 📁 Project Structure

```
rental-management-backend/
├── config/
│   ├── database.js          # MongoDB connection
│   ├── cloudinary.js        # Cloudinary configuration
│   └── razorpay.js          # Razorpay configuration
├── controllers/             # Business logic controllers
├── middleware/
│   ├── auth.js              # Authentication middleware
│   ├── errorHandler.js      # Error handling
│   ├── upload.js            # File upload handling
│   └── validation.js        # Input validation
├── models/
│   ├── User.js              # User model
│   ├── Product.js           # Product model
│   ├── Rental.js            # Rental model
│   ├── Invoice.js           # Invoice model
│   ├── Payment.js           # Payment model
│   ├── Pricelist.js         # Pricing model
│   └── Notification.js      # Notification model
├── routes/
│   ├── authRoutes.js        # Authentication routes
│   ├── userRoutes.js        # User management
│   ├── productRoutes.js     # Product management
│   ├── rentalRoutes.js      # Rental management
│   ├── invoiceRoutes.js     # Invoice management
│   ├── paymentRoutes.js     # Payment processing
│   ├── pricelistRoutes.js   # Pricing management
│   ├── reportRoutes.js      # Reports and analytics
│   ├── notificationRoutes.js # Notification management
│   └── dashboardRoutes.js   # Dashboard data
├── services/
│   └── cronJobs.js          # Automated tasks
├── utils/
│   ├── email.js             # Email service
│   └── helpers.js           # Utility functions
├── uploads/                 # File upload directory
├── .env.example            # Environment variables template
├── server.js               # Main server file
└── package.json
```

## 🔗 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `PUT /api/auth/profile` - Update profile
- `PUT /api/auth/change-password` - Change password
- `POST /api/auth/forgot-password` - Forgot password
- `PUT /api/auth/reset-password/:token` - Reset password

### Products
- `GET /api/products` - Get all products
- `POST /api/products` - Create product (Admin)
- `GET /api/products/:id` - Get product by ID
- `PUT /api/products/:id` - Update product (Admin)
- `DELETE /api/products/:id` - Delete product (Admin)
- `POST /api/products/:id/images` - Upload product images

### Rentals
- `GET /api/rentals` - Get user rentals
- `POST /api/rentals` - Create rental order
- `GET /api/rentals/:id` - Get rental details
- `PUT /api/rentals/:id` - Update rental
- `PUT /api/rentals/:id/confirm` - Confirm rental
- `PUT /api/rentals/:id/pickup` - Mark as picked up
- `PUT /api/rentals/:id/return` - Process return

### Payments
- `POST /api/payments/create-order` - Create payment order
- `POST /api/payments/verify` - Verify payment
- `GET /api/payments/:id` - Get payment details
- `POST /api/payments/:id/refund` - Process refund

### Invoices
- `GET /api/invoices` - Get user invoices
- `POST /api/invoices` - Create invoice
- `GET /api/invoices/:id` - Get invoice details
- `PUT /api/invoices/:id/pay` - Mark invoice as paid

### Reports
- `GET /api/reports/revenue` - Revenue reports
- `GET /api/reports/products` - Product performance
- `GET /api/reports/customers` - Customer analytics
- `GET /api/reports/rentals` - Rental statistics

## 🔐 Authentication

The API uses JWT (JSON Web Tokens) for authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

### User Roles
- **Customer**: Can browse products, create rentals, view their orders
- **End User**: Business operator with full system access including product management, rental management, reporting, and user management

## 💳 Payment Integration

### Razorpay Setup
1. Create a Razorpay account
2. Get your API keys from the dashboard
3. Add keys to your `.env` file
4. Test with Razorpay test mode

### Payment Flow
1. Frontend creates payment order via `/api/payments/create-order`
2. Razorpay checkout is initialized on frontend
3. After successful payment, verify via `/api/payments/verify`
4. System automatically updates rental and invoice status

## 📧 Email Configuration

### Gmail Setup (Recommended)
1. Enable 2-factor authentication on your Gmail account
2. Generate an app password
3. Use the app password in `EMAIL_PASS` environment variable

### Email Templates
The system includes pre-built email templates for:
- Welcome emails
- Rental confirmations
- Pickup reminders
- Return reminders
- Overdue notices
- Payment confirmations
- Invoice notifications

## 📅 Automated Tasks

The system includes automated cron jobs for:
- **Pickup Reminders**: Sent 24 hours before rental start
- **Return Reminders**: Sent 24 hours before rental end
- **Overdue Checks**: Daily check for overdue rentals
- **Notification Processing**: Process scheduled notifications
- **Data Cleanup**: Clean old notifications and logs

## 🔍 Monitoring & Health

### Health Check
```bash
GET /api/health
```

### System Status
The system provides comprehensive logging and error tracking:
- Request logging with Morgan
- Error handling with custom middleware
- Database connection monitoring
- External service health checks

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage
```

## 📊 Performance

### Database Optimization
- Indexed frequently queried fields
- Aggregation pipelines for complex queries
- Virtual fields for computed properties
- Efficient population of related documents

### Caching Strategy
- Ready for Redis integration
- Response compression enabled
- Optimized image delivery via Cloudinary

### Rate Limiting
- API rate limiting by IP
- Authentication attempt limiting
- File upload size limits

## 🔒 Security Features

- **Input Validation**: Comprehensive validation using express-validator
- **SQL Injection Protection**: MongoDB's native protection
- **XSS Protection**: Helmet security headers
- **Rate Limiting**: Prevent brute force attacks
- **JWT Security**: Secure token generation and validation
- **Password Security**: Bcrypt hashing with salt
- **CORS Configuration**: Proper cross-origin resource sharing

## 🚀 Deployment

### Environment-specific Configurations
- Development: Local MongoDB, test payment keys
- Production: MongoDB Atlas, live payment keys, email service

### Deployment Platforms
- **Heroku**: Ready for Heroku deployment
- **AWS**: EC2, Lambda, or ECS deployment
- **DigitalOcean**: App Platform deployment
- **Docker**: Containerization ready

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Contact the development team
- Check the documentation for common issues

## 🔄 Version History

- **v1.0.0**: Initial release with core rental functionality
- Complete CRUD operations for all entities
- Payment processing integration
- Automated notification system
- Comprehensive reporting
- Security and performance optimizations

---

**Built with ❤️ using the MERN Stack**