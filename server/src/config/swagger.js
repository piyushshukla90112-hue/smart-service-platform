export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'Smart Service Management & Booking Platform API',
    version: '1.1.0',
    description:
      'RESTful API documentation for Smart Service Booking system with JWT auth, slot scheduling, real-time notifications, reviews, multipart provider registration, and role-based analytics.',
  },
  servers: [
    {
      url: 'http://localhost:5000/api/v1',
      description: 'Development Server',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'accessToken',
      },
    },
  },
  paths: {
    '/auth/register': {
      post: {
        summary: 'Register a new Customer or Provider',
        description:
          'Registers a new user. For providers, multipart/form-data is required with 1 profileImage and 3-100 categoryImages (max 5MB each, JPG/PNG/WEBP).',
        requestBody: {
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password', 'role'],
                properties: {
                  name: { type: 'string', example: 'Alex Smith' },
                  email: { type: 'string', example: 'alex@example.com' },
                  password: { type: 'string', example: 'Password123!' },
                  role: { type: 'string', enum: ['customer', 'provider'], example: 'provider' },
                  phone: { type: 'string', example: '+91 9876543210' },
                  businessName: { type: 'string', example: 'Apex Spa & Care' },
                  category: { type: 'string', description: 'Category ObjectId or proposed name' },
                  categories: {
                    type: 'string',
                    description: 'JSON array of Category IDs or names',
                  },
                  customCategory: { type: 'string', description: 'Proposed new category name' },
                  city: { type: 'string', example: 'Mumbai' },
                  experienceYears: { type: 'number', example: 3 },
                  profileImage: {
                    type: 'string',
                    format: 'binary',
                    description: 'Required for providers: 1 image file (<= 5MB, JPG/PNG/WEBP)',
                  },
                  categoryImages: {
                    type: 'array',
                    items: { type: 'string', format: 'binary' },
                    description: 'Required for providers: 3 to 100 image files per category (<= 5MB each, JPG/PNG/WEBP). For multi-category registrations, files can also be submitted under categoryImages_{categoryId}.',
                  },
                },
              },
            },
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', example: 'John Customer' },
                  email: { type: 'string', example: 'john@example.com' },
                  password: { type: 'string', example: 'Password123!' },
                  role: { type: 'string', enum: ['customer', 'provider'], default: 'customer' },
                  phone: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          201: { description: 'Registration successful' },
          400: { description: 'Validation failed (e.g. invalid file type, < 3 or > 100 images, missing profile image)' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Login user and set access + refresh cookies',
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string' },
                  password: { type: 'string' },
                },
              },
            },
          },
        },
        responses: { 200: { description: 'Login successful' } },
      },
    },
    '/categories': {
      get: {
        summary: 'Get all categories with provider count and sample provider avatars',
        responses: {
          200: {
            description: 'Categories retrieved successfully with providerCount',
          },
        },
      },
    },
    '/categories/{slug}': {
      get: {
        summary: 'Get category details by slug with approved providers list and gallery',
        parameters: [
          {
            name: 'slug',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          200: { description: 'Category details and providers retrieved' },
          404: { description: 'Category not found' },
        },
      },
    },
    '/categories/{slug}/providers': {
      get: {
        summary: 'Get paginated list of providers under a category',
        parameters: [
          { name: 'slug', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 10 } },
        ],
        responses: {
          200: { description: 'Paginated category providers retrieved' },
        },
      },
    },
    '/services': {
      get: {
        summary: 'Get services list with search, filter, and pagination',
        responses: { 200: { description: 'Services retrieved successfully' } },
      },
    },
    '/services/recommendations': {
      get: {
        summary: 'Get personalized or top-rated recommended services with providerProfile',
        responses: { 200: { description: 'Recommendations retrieved' } },
      },
    },
    '/bookings': {
      post: {
        summary: 'Create a new slot booking (Customer)',
        security: [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: { 201: { description: 'Booking created successfully' } },
      },
    },
  },
};
