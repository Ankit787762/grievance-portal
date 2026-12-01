const express = require('express');
const cors = require('cors');
const errorHandler = require('./middlewares/errorHandler');
const authRoutes = require('./modules/auth/auth.routes');
const packageRoutes = require('./modules/packages/packages.routes');
const grievanceRoutes = require('./modules/grievances/grievances.routes');
const notificationRoutes = require('./modules/notifications/notifications.routes');
const usersRoutes = require('./modules/users/users.routes');
const companiesRoutes = require('./modules/users/companies.routes');
const routingRoutes = require('./modules/routing/routing.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');

const app = express();
app.use(cors());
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

app.use(errorHandler);
module.exports = app;
