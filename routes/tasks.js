const express = require('express');
const router = express.Router();
const db = require('../db');

// GET /tasks?filter=all&page=1&limit=5
router.get('/', (req, res) => {
  const { filter = 'all', page = 1, limit = 5 } = req.query;
  const pageNum = Math.max(1, parseInt(page) || 1);
  const limitNum = Math.max(1, parseInt(limit) || 5);
  const offset = (pageNum - 1) * limitNum;

  let whereClause = '';
  let params = [];
  if (filter === 'active') {
    whereClause = 'WHERE completed = ?';
    params.push(0);
  } else if (filter === 'completed') {
    whereClause = 'WHERE completed = ?';
    params.push(1);
  }

  // ЗАЩИТА ОТ SQLi: использование ? для LIMIT и OFFSET
  const query = `SELECT * FROM tasks ${whereClause} ORDER BY id DESC LIMIT ? OFFSET ?`;
  const finalParams = [...params, limitNum, offset];

  db.all(query, finalParams, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    db.get(`SELECT 
      (SELECT COUNT(*) FROM tasks) AS totalAll,
      (SELECT COUNT(*) FROM tasks WHERE completed = 0) AS totalActive,
      (SELECT COUNT(*) FROM tasks WHERE completed = 1) AS totalCompleted
    `, (err, counts) => {
      if (err) return res.status(500).json({ error: err.message });

      const total = filter === 'active' ? counts.totalActive :
                    filter === 'completed' ? counts.totalCompleted :
                    counts.totalAll;

      res.json({
        tasks: rows.map(row => ({ ...row, completed: row.completed === 1 })),
        total,
        counts
      });
    });
  });
});

// POST /tasks
router.post('/', (req, res) => {
  const text = String(req.body.text || '').trim();

  // ЗАЩИТА ОТ DoS: ограничение длины строки, чтобы не перегружать БД и рендер
  if (text.length > 250) {
    return res.status(400).json({ error: "Текст слишком длинный (макс. 250 симв.)" });
  }

  // ЗАЩИТА ОТ SQLi: параметры передаются отдельным массивом
  db.run(`INSERT INTO tasks (text, completed) VALUES (?, ?)`, [text, 0], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, status: 'ok' });
  });
});

// PATCH /tasks/:id
router.patch('/:id', (req, res) => {
  const id = parseInt(req.params.id);
  db.get("SELECT * FROM tasks WHERE id = ?", [id], (err, task) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!task) return res.status(404).json({ error: "Задача не найдена" });

    const newText = req.body.text !== undefined ? String(req.body.text) : task.text;
    const newCompleted = req.body.completed !== undefined ? (req.body.completed ? 1 : 0) : task.completed;

    // ЗАЩИТА ОТ SQLi: идентификатор и данные экранируются драйвером БД через ?
    db.run("UPDATE tasks SET text = ?, completed = ? WHERE id = ?", [newText, newCompleted, id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ status: "ok" });
    });
  });
});

// DELETE /tasks/:id
router.delete('/:id', (req, res) => {
  const id = parseInt(req.params.id);
  db.run(`DELETE FROM tasks WHERE id = ?`, [id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ status: 'ok' });
  });
});

// DELETE /tasks/completed
router.delete('/completed', (req, res) => {
  db.run(`DELETE FROM tasks WHERE completed = 1`, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ status: 'ok', deleted: this.changes });
  });
});

module.exports = router;