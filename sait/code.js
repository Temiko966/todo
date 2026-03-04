// Состояние
let tasks = [];
let currentFilter = 'all';
let currentPage = 1;
const tasksPerPage = 5;
let editingTaskId = null;
let totalTasks = 0;

const API_BASE = 'http://localhost:3000';

// Элементы DOM
const taskInput = document.getElementById('taskInput');
const taskList = document.getElementById('taskList');
const allCounter = document.getElementById('all-counter');
const activeCounter = document.getElementById('active-counter');
const completedCounter = document.getElementById('completed-counter');
const currentPageSpan = document.getElementById('currentPage');
const prevPageButton = document.getElementById('prevPage');
const nextPageButton = document.getElementById('nextPage');
const selectAllCheckbox = document.getElementById('selectAll');

// Загрузка задач с сервера
async function fetchTasks() {
  const url = `${API_BASE}/tasks?filter=${currentFilter}&page=${currentPage}&limit=${tasksPerPage}`;
  try {
    const response = await fetch(url);
    const data = await response.json();
    if (data.tasks.length === 0 && currentPage > 1) {
      currentPage--;
      return fetchTasks();
    }
    tasks = data.tasks;
    totalTasks = data.total;
    allCounter.textContent = data.counts.totalAll;
    activeCounter.textContent = data.counts.totalActive;
    completedCounter.textContent = data.counts.totalCompleted;
    renderTasks();
    updatePagination(data.counts);
  } catch (e) { console.error(e); }
}

// ЗАЩИТА ОТ XSS: замена опасных символов на безопасные HTML-сущности
function escapeHTML(str) {
  if (!str) return '';
  return str.toString()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Отрисовка списка задач
function renderTasks() {
  taskList.innerHTML = '';
  if (tasks.length === 0) {
    taskList.innerHTML = '<div class="empty-state"><h3>Нет задач</h3></div>';
    return;
  }

  // ЗАЩИТА ОТ XSS: текст выводится через escapeHTML()
  tasks.forEach(task => {
    const isEditing = editingTaskId === task.id;
    const html = `
      <div class="task-item ${task.completed ? 'completed' : ''}" data-id="${task.id}">
        <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''}>
        <div class="task-text ${task.completed ? 'completed-text' : ''}">
          ${isEditing ? `<input type="text" class="edit-input" value="${escapeHTML(task.text)}">` : escapeHTML(task.text)}
        </div>
        <button class="delete-task">Удалить</button>
      </div>
    `;
    taskList.insertAdjacentHTML('beforeend', html);
  });
  attachEvents();
}

// Обновление пагинации и чекбокса «Выбрать все»
function updatePagination(counts) {
  const totalPages = Math.ceil(totalTasks / tasksPerPage) || 1;
  currentPageSpan.textContent = currentPage;
  prevPageButton.disabled = currentPage <= 1;
  nextPageButton.disabled = currentPage >= totalPages;
  if (counts) {
    selectAllCheckbox.checked = (counts.totalAll > 0 && counts.totalActive === 0);
  }
}

// Переключение всех задач
async function toggleAll() {
  const state = selectAllCheckbox.checked;
  const res = await fetch(`${API_BASE}/tasks?limit=9999`);
  const data = await res.json();
  await Promise.all(data.tasks.map(t =>
    fetch(`${API_BASE}/tasks/${t.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: state })
    })
  ));
  fetchTasks();
}

// Переключение одной задачи
async function toggleTask(id, completed) {
  try {
    await fetch(`${API_BASE}/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed })
    });
    fetchTasks();
  } catch (e) { console.error(e); }
}

// Привязка событий к элементам задач
function attachEvents() {
  document.querySelectorAll('.task-checkbox').forEach(cb => {
    cb.onchange = (e) => toggleTask(e.target.closest('.task-item').dataset.id, e.target.checked);
  });
  document.querySelectorAll('.delete-task').forEach(btn => {
    btn.onclick = (e) => deleteTask(e.target.closest('.task-item').dataset.id);
  });
  document.querySelectorAll('.task-text').forEach(div => {
    div.ondblclick = (e) => {
      if (editingTaskId) return;
      const taskItem = e.target.closest('.task-item');
      if (taskItem) {
        editingTaskId = parseInt(taskItem.dataset.id);
        renderTasks();
      }
    };
  });
  const editInput = document.querySelector('.edit-input');
  if (editInput && editingTaskId) {
    editInput.focus();
    editInput.onkeydown = (ev) => {
      if (ev.key === 'Enter') saveEdit(editingTaskId, editInput.value);
      if (ev.key === 'Escape') { editingTaskId = null; renderTasks(); }
    };
    editInput.onblur = () => { editingTaskId = null; renderTasks(); };
  }
}

// Сохранение отредактированного текста
async function saveEdit(id, newText) {
  if (!newText.trim()) return;
  await fetch(`${API_BASE}/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: newText.trim() })
  });
  editingTaskId = null;
  fetchTasks();
}

// Добавление новой задачи
async function addTask() {
  const text = taskInput.value.trim();
  if (!text) return;
  await fetch(`${API_BASE}/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, completed: false })
  });
  taskInput.value = '';
  taskInput.focus();
  currentPage = 1;
  fetchTasks();
}

// Удаление одной задачи
async function deleteTask(id) {
  try {
    const response = await fetch(`${API_BASE}/tasks/${id}`, { method: 'DELETE' });
    if (response.ok) fetchTasks();
  } catch (e) { console.error(e); }
}

// Обработчики интерфейса
taskInput.onkeydown = (e) => {
  if (e.key === 'Enter') addTask();
  else if (e.key === 'Escape') taskInput.value = '';
};
document.getElementById('addButton').onclick = addTask;
document.getElementById('deleteSelected').onclick = async () => {
  try {
    const response = await fetch(`${API_BASE}/tasks/completed`, { method: 'DELETE' });
    if (response.ok) {
      console.log('Удалено задач:', (await response.json()).deleted);
      fetchTasks();
    }
  } catch (e) { console.error(e); }
};
selectAllCheckbox.onchange = toggleAll;

// Переключение вкладок
document.querySelectorAll('.tab').forEach(tab => {
  tab.onclick = () => {
    document.querySelector('.tab.active').classList.remove('active');
    tab.classList.add('active');
    currentFilter = tab.dataset.filter;
    currentPage = 1;
    fetchTasks();
  };
});

// Пагинация
prevPageButton.onclick = () => { if (currentPage > 1) { currentPage--; fetchTasks(); } };
nextPageButton.onclick = () => { currentPage++; fetchTasks(); };

// Инициализация
fetchTasks();
taskInput.focus();