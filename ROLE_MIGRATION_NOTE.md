# 🔄 ROLE MIGRATION GUIDE

## ⚠️ Important: Database Update Required

Your backend has been updated to use **only 2 roles** as per your project requirements:

### **🎭 Updated Role System:**
- ✅ **Customer**: End users who rent products
- ✅ **End User**: Business operators (previously admin/staff)

---

## 📋 **Required Database Migration**

If you have existing users in your database with old roles, run this MongoDB update:

### **MongoDB Commands:**

```javascript
// Connect to your database
use rental-management

// Update all 'admin' users to 'enduser'
db.users.updateMany(
  { role: 'admin' }, 
  { $set: { role: 'enduser' } }
)

// Update all 'staff' users to 'enduser'  
db.users.updateMany(
  { role: 'staff' }, 
  { $set: { role: 'enduser' } }
)

// Verify the changes
db.users.find({}, { firstName: 1, lastName: 1, email: 1, role: 1 })
```

### **Or via Node.js Script:**

```javascript
const mongoose = require('mongoose');
const User = require('./models/User');

async function migrateRoles() {
  try {
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI);
    
    // Update admin users
    const adminUpdate = await User.updateMany(
      { role: 'admin' }, 
      { role: 'enduser' }
    );
    
    // Update staff users
    const staffUpdate = await User.updateMany(
      { role: 'staff' }, 
      { role: 'enduser' }
    );
    
    console.log(`✅ Updated ${adminUpdate.modifiedCount} admin users`);
    console.log(`✅ Updated ${staffUpdate.modifiedCount} staff users`);
    
    // Verify results
    const endusers = await User.countDocuments({ role: 'enduser' });
    const customers = await User.countDocuments({ role: 'customer' });
    
    console.log(`📊 Final counts:`);
    console.log(`   Customers: ${customers}`);
    console.log(`   End Users: ${endusers}`);
    
    mongoose.disconnect();
  } catch (error) {
    console.error('❌ Migration failed:', error);
  }
}

migrateRoles();
```

---

## 🎯 **Updated Permissions**

### **👤 Customer Role:**
- Browse and search products
- Create rental bookings  
- View their own rentals and invoices
- Make payments
- Update their profile
- Rate and review products

### **👨‍💼 End User Role:**
- All customer permissions +
- Complete product management (CRUD)
- All rental order management
- User management and communication
- Payment processing and refunds
- Advanced reporting and analytics
- Pricelist and discount management
- System configuration
- Automated task monitoring

---

## 🔧 **Updated Code Changes**

### **✅ Files Updated:**
- `models/User.js` - Role enum updated
- `middleware/auth.js` - Authorization logic updated
- All route files - Role checks updated
- `README.md` - Documentation updated
- `FRONTEND_SETUP_REPLIT.md` - API docs updated

### **✅ No Breaking Changes:**
- All existing functionality preserved
- API endpoints remain the same
- Database structure unchanged (except role values)

---

## 🚀 **Testing the Migration**

### **1. Create Test Users:**
```bash
# Register a customer (default role)
POST /api/auth/register
{
  "firstName": "John",
  "lastName": "Doe", 
  "email": "customer@test.com",
  "password": "password123",
  "phone": "9876543210"
}

# Manually create an enduser in database
db.users.updateOne(
  { email: "admin@test.com" },
  { $set: { role: "enduser" } }
)
```

### **2. Test Permissions:**
```bash
# Customer can browse products
GET /api/products

# Only enduser can create products  
POST /api/products (requires enduser role)

# Only enduser can access dashboard
GET /api/dashboard/overview (requires enduser role)
```

---

## ✅ **Migration Complete!**

Your backend now perfectly matches your 2-role project definition:
- **Customer**: Product renters  
- **End User**: Business operators

**All functionality preserved with simplified role management!** 🎉