const express = require('express');
const app = express();
const PORT = 3000;

// Middleware для разбора JSON
app.use(express.json());

// Ручная настройка CORS (без библиотеки cors)
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Логирование всех входящих запросов (по требованию)
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

// Подключаем маршруты для задач
const tasksRouter = require('./routes/tasks');
app.use('/tasks', tasksRouter);

// Запуск сервера
app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});