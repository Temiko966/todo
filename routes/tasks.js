const express = require('express');
const router = express.Router();
const db = require('../db'); // импортируем подключение к БД

// ----- GET /tasks – получение списка задач -----
router.get('/', (req, res) => {
  const { filter = 'all', page = 1, limit = 5 } = req.query;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const offset = (pageNum - 1) * limitNum;

  let whereClause = '';
  if (filter === 'active') {
    whereClause = 'WHERE completed = 0';
  } else if (filter === 'completed') {
    whereClause = 'WHERE completed = 1';
  }

  // Запрос для получения задач текущей страницы
  const query = `SELECT * FROM tasks ${whereClause} ORDER BY id DESC LIMIT ${limitNum} OFFSET ${offset}`;

  // Запрос для подсчёта общего количества задач по фильтру
  const countQuery = `
    SELECT
      (SELECT COUNT(*) FROM tasks) as totalAll,
      (SELECT COUNT(*) FROM tasks WHERE completed = 0) as totalActive,
      (SELECT COUNT(*) FROM tasks WHERE completed = 1) as totalCompleted
  `;

  db.all(query, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    db.get(countQuery, (err, counts) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      const total = filter === 'active'
        ? counts.totalActive
        : (filter === 'completed' ? counts.totalCompleted : counts.totalAll);

      res.json({
        tasks: rows.map(row => ({ ...row, completed: row.completed === 1 })),
        total: total,
        counts: counts || { totalAll: 0, totalActive: 0, totalCompleted: 0 }
      });
    });
  });
});

// ----- POST /tasks – создание задачи (mass assignment) -----
router.post('/', (req, res) => {
  const fields = Object.keys(req.body);
  const values = fields.map(f => {
    const val = req.body[f];
    // Для строк обрамляем кавычками, для boolean превращаем в 0/1, остальное как есть
    if (typeof val === 'string') return `'${val}'`;
    if (typeof val === 'boolean') return val ? 1 : 0;
    return val;
  });

  const query = `INSERT INTO tasks (${fields.join(', ')}) VALUES (${values.join(', ')})`;

  db.run(query, function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ id: this.lastID, status: 'ok' });
  });
});

// ----- PATCH /tasks/:id – частичное обновление (mass assignment) -----
router.patch('/:id', (req, res) => {
  const id = req.params.id;
  const updates = Object.keys(req.body).map(f => {
    const val = req.body[f];
    if (typeof val === 'string') return `${f} = '${val}'`;
    if (typeof val === 'boolean') return `${f} = ${val ? 1 : 0}`;
    return `${f} = ${val}`;
  });

  if (updates.length === 0) {
    return res.status(400).json({ error: 'Нет полей для обновления' });
  }

  const query = `UPDATE tasks SET ${updates.join(', ')} WHERE id = ${id}`;

  db.run(query, function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Задача не найдена' });
    }
    res.json({ status: 'ok' });
  });
});

// ----- DELETE /tasks/completed – удаление всех выполненных задач -----
router.delete('/completed', (req, res) => {
  const query = `DELETE FROM tasks WHERE completed = 1`;

  db.run(query, function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ status: 'ok', deleted: this.changes });
  });
});

// ----- DELETE /tasks/:id – удаление одной задачи -----
router.delete('/:id', (req, res) => {
  const id = req.params.id;
  const query = `DELETE FROM tasks WHERE id = ${id}`;

  db.run(query, function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Задача не найдена' });
    }
    res.json({ status: 'ok' });
  });
});

module.exports = router;