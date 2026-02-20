let tasks = [];
let currentFilter = 'all';
let currentPage = 1;
const tasksPerPage = 5;
let totalTasks = 0;
let totalActiveGlobal = 0; // Для отслеживания галочки "Выбрать все"
let editingTaskId = null;
let pendingChanges = {}; 
let saveTimeout = null;

const API_BASE = 'http://localhost:3000';

const taskInput = document.getElementById('taskInput');
const taskList = document.getElementById('taskList');
const allCounter = document.getElementById('all-counter');
const activeCounter = document.getElementById('active-counter');
const completedCounter = document.getElementById('completed-counter');
const currentPageSpan = document.getElementById('currentPage');
const prevPageButton = document.getElementById('prevPage');
const nextPageButton = document.getElementById('nextPage');
const selectAllCheckbox = document.getElementById('selectAll');

async function fetchTasks() {
    const url = `${API_BASE}/tasks?filter=${currentFilter}&page=${currentPage}&limit=${tasksPerPage}`;
    try {
        const response = await fetch(url);
        const data = await response.json();
        tasks = data.tasks;
        totalTasks = data.total;
        totalActiveGlobal = data.counts.totalActive;

        allCounter.textContent = data.counts.totalAll;
        activeCounter.textContent = data.counts.totalActive;
        completedCounter.textContent = data.counts.totalCompleted;

        renderTasks();
        updatePagination(data.counts);
    } catch (e) { console.error(e); }
}

function renderTasks() {
    if (tasks.length === 0) {
        taskList.innerHTML = '<div class="empty-state"><h3>Нет задач</h3></div>';
        return;
    }
    taskList.innerHTML = tasks.map(task => {
        const isEditing = editingTaskId === task.id;
        const isCompleted = pendingChanges[task.id] !== undefined ? pendingChanges[task.id] : task.completed;
        return `
            <div class="task-item ${isCompleted ? 'completed' : ''}" data-id="${task.id}">
                <input type="checkbox" class="task-checkbox" ${isCompleted ? 'checked' : ''}>
                <div class="task-text ${isCompleted ? 'completed-text' : ''}">
                    ${isEditing ? `<input type="text" class="edit-input" value="${task.text}">` : task.text}
                </div>
                <button class="delete-task">Удалить</button>
            </div>
        `;
    }).join('');
    attachEvents();
}

function updatePagination(counts) {
    const totalPages = Math.ceil(totalTasks / tasksPerPage) || 1;
    currentPageSpan.textContent = currentPage;
    prevPageButton.disabled = (currentPage <= 1);
    nextPageButton.disabled = (currentPage >= totalPages);

    // Логика чекбокса "Выбрать все":
    // Если активных задач 0 и всего задач больше 0 — значит все выбраны.
    if (counts) {
        selectAllCheckbox.checked = (counts.totalAll > 0 && counts.totalActive === 0);
    }
}

async function toggleAll() {
    const state = selectAllCheckbox.checked;
    // Берем список всех задач, чтобы обновить всю базу
    const res = await fetch(`${API_BASE}/tasks?limit=9999`);
    const data = await res.json();
    
    const updates = data.tasks.map(t => 
        fetch(`${API_BASE}/tasks/${t.id}`, {
            method: 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ completed: state })
        })
    );

    await Promise.all(updates);
    fetchTasks();
}

function toggleTask(id, completed) {
    pendingChanges[id] = completed;
    renderTasks();
    if (saveTimeout) clearTimeout(saveTimeout);
    saveTimeout = setTimeout(async () => {
        const ids = Object.keys(pendingChanges);
        for (let taskId of ids) {
            await fetch(`${API_BASE}/tasks/${taskId}`, {
                method: 'PATCH',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ completed: pendingChanges[taskId] })
            });
        }
        pendingChanges = {};
        fetchTasks(); 
    }, 1500);
}

// ... (остальные функции attachEvents, addTask, deleteTask, saveEdit без изменений) ...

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
            editingTaskId = parseInt(e.target.closest('.task-item').dataset.id);
            renderTasks();
            const inp = document.querySelector('.edit-input');
            if(inp) {
                inp.focus();
                inp.onkeydown = (ev) => {
                    if (ev.key === 'Enter') saveEdit(editingTaskId, inp.value);
                    if (ev.key === 'Escape') { editingTaskId = null; renderTasks(); }
                };
            }
        };
    });
}

async function saveEdit(id, newText) {
    if (!newText.trim()) return;
    await fetch(`${API_BASE}/tasks/${id}`, {
        method: 'PATCH',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ text: newText.trim() })
    });
    editingTaskId = null;
    fetchTasks();
}

async function addTask() {
    const text = taskInput.value.trim();
    if (!text) return;
    await fetch(`${API_BASE}/tasks`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ text: text, completed: false })
    });
    taskInput.value = '';
    taskInput.focus();
    currentPage = 1;
    fetchTasks();
}

async function deleteTask(id) {
    await fetch(`${API_BASE}/tasks/${id}`, { method: 'DELETE' });
    delete pendingChanges[id];
    fetchTasks();
}

taskInput.onkeydown = (e) => { if (e.key === 'Enter') addTask(); };
document.getElementById('addButton').onclick = addTask;

document.getElementById('deleteSelected').onclick = async () => {
    await fetch(`${API_BASE}/tasks/completed`, { method: 'DELETE' });
    currentPage = 1;
    fetchTasks();
};

selectAllCheckbox.onchange = toggleAll;

document.querySelectorAll('.tab').forEach(tab => {
    tab.onclick = () => {
        document.querySelector('.tab.active').classList.remove('active');
        tab.classList.add('active');
        currentFilter = tab.dataset.filter;
        currentPage = 1;
        fetchTasks();
    };
});

prevPageButton.onclick = () => { if (currentPage > 1) { currentPage--; fetchTasks(); } };
nextPageButton.onclick = () => { currentPage++; fetchTasks(); };

fetchTasks();
taskInput.focus();