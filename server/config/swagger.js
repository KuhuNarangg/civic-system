const swaggerUi = require('swagger-ui-express');

// Hand-authored OpenAPI 3 document describing the Phase 1 API surface.
const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Civic Reporter API',
    version: '1.0.0',
    description:
      'Smart Civic Issue Reporting System. Citizens report geo-tagged civic issues; ' +
      'admins triage them. Access tokens are short-lived (15m); a rotating refresh ' +
      'token is stored in an httpOnly cookie.'
  },
  servers: [
    { url: '/api', description: 'Same-origin' },
    { url: 'http://localhost:5000/api', description: 'Local dev' }
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          details: { type: 'array', items: { type: 'object' } }
        }
      },
      AuthResponse: {
        type: 'object',
        properties: {
          token: { type: 'string', description: '15-minute access token' },
          user: { $ref: '#/components/schemas/User' }
        }
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string' },
          role: { type: 'string', enum: ['citizen', 'admin'] },
          complaintsCount: { type: 'integer' }
        }
      },
      Complaint: {
        type: 'object',
        properties: {
          _id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          category: {
            type: 'string',
            enum: ['pothole', 'garbage', 'water_leak', 'streetlight', 'other']
          },
          status: {
            type: 'string',
            enum: ['pending', 'in_review', 'in_progress', 'resolved', 'rejected']
          },
          severity: { type: 'integer', minimum: 1, maximum: 5 },
          imageUrl: { type: 'string' },
          address: { type: 'string' },
          upvotes: { type: 'integer' },
          isDuplicate: { type: 'boolean' },
          reportedBy: {
            type: 'object',
            properties: { _id: { type: 'string' }, name: { type: 'string' } }
          }
        }
      }
    }
  },
  security: [],
  paths: {
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a citizen account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string', minLength: 2 },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 6 }
                }
              }
            }
          }
        },
        responses: {
          201: {
            description: 'Created',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } }
          },
          400: { description: 'Validation failed' },
          409: { description: 'Email already in use' }
        }
      }
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Log in; returns an access token and sets the refresh cookie',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string' }
                }
              }
            }
          }
        },
        responses: {
          200: {
            description: 'OK',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/AuthResponse' } } }
          },
          401: { description: 'Invalid credentials' }
        }
      }
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate the refresh cookie and issue a new access token',
        responses: {
          200: { description: 'OK' },
          401: { description: 'Missing, invalid, or reused refresh token' }
        }
      }
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke the refresh token and clear the cookie',
        responses: { 200: { description: 'OK' } }
      }
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Current authenticated user',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'OK' }, 401: { description: 'Unauthenticated' } }
      }
    },
    '/complaints': {
      get: {
        tags: ['Complaints'],
        summary: 'Public, paginated list of complaints',
        parameters: [
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'lat', in: 'query', schema: { type: 'number' } },
          { name: 'lng', in: 'query', schema: { type: 'number' } },
          { name: 'radius', in: 'query', schema: { type: 'number' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } }
        ],
        responses: { 200: { description: 'OK' } }
      },
      post: {
        tags: ['Complaints'],
        summary: 'Submit a complaint (multipart/form-data)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['title', 'description', 'latitude', 'longitude'],
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  category: { type: 'string' },
                  latitude: { type: 'number' },
                  longitude: { type: 'number' },
                  address: { type: 'string' },
                  image: { type: 'string', format: 'binary' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Created' },
          400: { description: 'Validation failed' },
          401: { description: 'Unauthenticated' }
        }
      }
    },
    '/complaints/my': {
      get: {
        tags: ['Complaints'],
        summary: "Current user's complaints",
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'OK' }, 401: { description: 'Unauthenticated' } }
      }
    },
    '/complaints/{id}': {
      get: {
        tags: ['Complaints'],
        summary: 'Complaint detail (reporter email hidden)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'OK' },
          400: { description: 'Invalid id' },
          404: { description: 'Not found' }
        }
      }
    },
    '/complaints/{id}/upvote': {
      patch: {
        tags: ['Complaints'],
        summary: 'Toggle upvote (atomic)',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'OK' }, 401: { description: 'Unauthenticated' } }
      }
    },
    '/admin/complaints': {
      get: {
        tags: ['Admin'],
        summary: 'Paginated list with filters, search and sort',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'OK' }, 403: { description: 'Admin only' } }
      }
    },
    '/admin/complaints/{id}/status': {
      patch: {
        tags: ['Admin'],
        summary: 'Update status and notify the citizen',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: {
                    type: 'string',
                    enum: ['pending', 'in_review', 'in_progress', 'resolved', 'rejected']
                  },
                  note: { type: 'string' }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'OK' }, 400: { description: 'Validation failed' } }
      }
    },
    '/admin/complaints/{id}/duplicate': {
      patch: {
        tags: ['Admin'],
        summary: 'Mark or unmark a complaint as a duplicate',
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/admin/stats': {
      get: {
        tags: ['Admin'],
        summary: 'Dashboard metrics (Mongo aggregation)',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'OK' }, 403: { description: 'Admin only' } }
      }
    },
    '/admin/export': {
      get: {
        tags: ['Admin'],
        summary: 'Export filtered complaints as CSV',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'text/csv' } }
      }
    }
  }
};

module.exports = { swaggerUi, swaggerSpec };
