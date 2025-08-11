const multer = require('multer');
const path = require('path');
const { AppError } = require('./errorHandler');

// Configure multer for memory storage (we'll upload to Cloudinary)
const storage = multer.memoryStorage();

// File filter function
const fileFilter = (req, file, cb) => {
  // Check file type
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else if (file.mimetype === 'application/msword' || 
             file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    cb(null, true);
  } else if (file.mimetype === 'application/vnd.ms-excel' || 
             file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    cb(null, true);
  } else {
    cb(new AppError('File type not supported. Please upload images, PDFs, Word documents, or Excel files only.', 400), false);
  }
};

// Create multer upload middleware
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 10 // Maximum 10 files
  },
  fileFilter: fileFilter
});

// Specific middleware for different upload types
const uploadProductImages = upload.array('images', 10);

const uploadSingleImage = upload.single('image');

const uploadProfileImage = upload.single('profileImage');

const uploadDocuments = upload.array('documents', 5);

const uploadInvoiceAttachments = upload.array('attachments', 5);

const uploadPaymentReceipt = upload.single('receipt');

// Generic upload middleware with custom validation
const uploadWithValidation = (fieldName, maxFiles = 1, allowedTypes = ['image']) => {
  return [
    upload.array(fieldName, maxFiles),
    (req, res, next) => {
      if (!req.files || req.files.length === 0) {
        return next();
      }

      // Validate each file
      for (const file of req.files) {
        const fileType = file.mimetype.split('/')[0];
        
        if (allowedTypes.includes('image') && fileType === 'image') {
          continue;
        }
        
        if (allowedTypes.includes('document') && 
            (file.mimetype === 'application/pdf' || 
             file.mimetype.includes('word') || 
             file.mimetype.includes('excel'))) {
          continue;
        }
        
        return next(new AppError(`Invalid file type: ${file.mimetype}. Allowed types: ${allowedTypes.join(', ')}.`, 400));
      }
      
      next();
    }
  ];
};

// Middleware to handle upload errors
const handleUploadErrors = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError('File size too large. Maximum size is 10MB.', 400));
    }
    
    if (err.code === 'LIMIT_FILE_COUNT') {
      return next(new AppError('Too many files uploaded.', 400));
    }
    
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return next(new AppError('Unexpected file field.', 400));
    }
    
    return next(new AppError('File upload error.', 400));
  }
  
  next(err);
};

// Middleware to validate image dimensions and size
const validateImageDimensions = (maxWidth = 2000, maxHeight = 2000) => {
  return async (req, res, next) => {
    if (!req.files || req.files.length === 0) {
      return next();
    }

    const sharp = require('sharp');
    
    try {
      for (const file of req.files) {
        if (file.mimetype.startsWith('image/')) {
          const metadata = await sharp(file.buffer).metadata();
          
          if (metadata.width > maxWidth || metadata.height > maxHeight) {
            return next(new AppError(`Image dimensions too large. Maximum size is ${maxWidth}x${maxHeight} pixels.`, 400));
          }
        }
      }
      
      next();
    } catch (error) {
      next(new AppError('Error processing image.', 400));
    }
  };
};

// Middleware to optimize images before upload
const optimizeImages = () => {
  return async (req, res, next) => {
    if (!req.files || req.files.length === 0) {
      return next();
    }

    const sharp = require('sharp');
    
    try {
      for (let i = 0; i < req.files.length; i++) {
        const file = req.files[i];
        
        if (file.mimetype.startsWith('image/')) {
          // Optimize image
          const optimizedBuffer = await sharp(file.buffer)
            .resize(1200, 1200, {
              fit: 'inside',
              withoutEnlargement: true
            })
            .jpeg({
              quality: 85,
              progressive: true
            })
            .toBuffer();
          
          // Update file buffer and size
          req.files[i].buffer = optimizedBuffer;
          req.files[i].size = optimizedBuffer.length;
        }
      }
      
      next();
    } catch (error) {
      next(new AppError('Error optimizing images.', 400));
    }
  };
};

// Convert buffer to base64 data URL for Cloudinary
const convertToDataUrl = (req, res, next) => {
  if (req.files && req.files.length > 0) {
    req.files.forEach(file => {
      file.dataUrl = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;
    });
  } else if (req.file) {
    req.file.dataUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
  }
  
  next();
};

// Validate file types for specific use cases
const validateFileTypes = (allowedTypes = []) => {
  return (req, res, next) => {
    if (!req.files || req.files.length === 0) {
      return next();
    }

    for (const file of req.files) {
      const isAllowed = allowedTypes.some(type => {
        if (type === 'image') return file.mimetype.startsWith('image/');
        if (type === 'pdf') return file.mimetype === 'application/pdf';
        if (type === 'document') return file.mimetype.includes('document') || file.mimetype === 'application/pdf';
        return file.mimetype.includes(type);
      });

      if (!isAllowed) {
        return next(new AppError(`File type ${file.mimetype} not allowed. Allowed types: ${allowedTypes.join(', ')}.`, 400));
      }
    }

    next();
  };
};

module.exports = {
  upload,
  uploadProductImages,
  uploadSingleImage,
  uploadProfileImage,
  uploadDocuments,
  uploadInvoiceAttachments,
  uploadPaymentReceipt,
  uploadWithValidation,
  handleUploadErrors,
  validateImageDimensions,
  optimizeImages,
  convertToDataUrl,
  validateFileTypes
};