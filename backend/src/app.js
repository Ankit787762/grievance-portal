const express = require('express');
const cors = require('cors');
const AppError = require('./utils/AppError');
const errorHandler = require('./middlewares/errorHandler');
const authRoutes = require('./modules/auth/auth.routes');
const packageRoutes = require('./modules/packages/packages.routes');
const grievanceRoutes = require('./modules/grievances/grievances.routes');
const notificationRoutes = require('./modules/notifications/notifications.routes');
const usersRoutes = require('./modules/users/users.routes');
const companiesRoutes = require('./modules/users/companies.routes');
const routingRoutes = require('./modules/routing/routing.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const testClockRoutes = require('./modules/testclock/testclock.routes');
const holidaysRoutes = require('./modules/holidays/holidays.routes');
const auditRoutes = require('./modules/audit/audit.routes');
const leavesRoutes = require('./modules/leaves/leaves.routes');

const app = express();
const allowedOrigin = process.env.CORS_ORIGIN
  || (process.env.NODE_ENV === 'development' ? 'http://localhost:5173' : null);
app.use(cors({
  origin(origin, callback) {
    if (!origin || origin === allowedOrigin) return callback(null, true);
    return callback(new AppError('Origin is not allowed by CORS.', 403));
  },
}));
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/grievances', grievanceRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/companies', companiesRoutes);
app.use('/api/routing', routingRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/test-clock', testClockRoutes);
app.use('/api/holidays', holidaysRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/leaves', leavesRoutes);

app.use(errorHandler);
module.exports = app;
