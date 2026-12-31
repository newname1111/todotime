
const STORAGE_KEY = "class-todo-items-v1";

const todoForm = document.getElementById("todo-form");
const todoInput = document.getElementById("todo-input");
const todoList = document.getElementById("todo-list");
const emptyMessage = document.getElementById("empty-message");

const timerDisplay = document.getElementById("timer-display");
const selectedTaskLabel = document.getElementById("selected-task");
const timerStatus = document.getElementById("timer-status");

const hoursWheel = document.getElementById("hours-wheel");
const minutesWheel = document.getElementById("minutes-wheel");
const secondsWheel = document.getElementById("seconds-wheel");

const startButton = document.getElementById("timer-start");
const pauseButton = document.getElementById("timer-pause");
const resetButton = document.getElementById("timer-reset");

const confirmOverlay = document.getElementById("confirm-overlay");
const confirmYes = document.getElementById("confirm-yes");
const confirmNo = document.getElementById("confirm-no");

const ITEM_HEIGHT = 42;

let todos = loadTodos();
let selectedTodoId = null;

let hours = 0;
let minutes = 25;
let seconds = 0;

let remainingSeconds = 25 * 60;
let endTime = null;
let timerInterval = null;
let isRunning = false;

let pendingDeleteTodoId = null;
let draggedTodoId = null;

function createId() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function loadTodos() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(saved)) return [];

    return saved.map((item) => ({
      id: item.id || createId(),
      text: String(item.text || ""),
      completed: Boolean(item.completed),
      durationSeconds: Number.isFinite(Number(item.durationSeconds))
        ? Math.max(0, Math.floor(Number(item.durationSeconds)))
        : 25 * 60
    }));
  } catch {
    return [];
  }
}

function saveTodos() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
}

function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safeSeconds / 3600);
  const m = Math.floor((safeSeconds % 3600) / 60);
  const s = safeSeconds % 60;

  return [h, m, s]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function secondsToParts(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  return {
    hours: Math.floor(safeSeconds / 3600),
    minutes: Math.floor((safeSeconds % 3600) / 60),
    seconds: safeSeconds % 60
  };
}

function getWheelValue(wheel) {
  const options = [...wheel.querySelectorAll(".wheel-option")];
  if (options.length === 0) return 0;

  const index = Math.round(wheel.scrollTop / ITEM_HEIGHT);
  return Math.max(0, Math.min(options.length - 1, index));
}

function setWheelValue(wheel, value) {
  const options = [...wheel.querySelectorAll(".wheel-option")];
  const safeValue = Math.max(0, Math.min(options.length - 1, value));

  wheel.scrollTop = safeValue * ITEM_HEIGHT;
  updateWheelHighlight(wheel);
}

function updateWheelHighlight(wheel) {
  const selected = getWheelValue(wheel);
  wheel.querySelectorAll(".wheel-option").forEach((option, index) => {
    option.classList.toggle("active", index === selected);
  });
}

function createWheel(wheel, maxValue, initialValue) {
  wheel.innerHTML = "";

  const topSpacer = document.createElement("div");
  topSpacer.className = "wheel-spacer";
  wheel.appendChild(topSpacer);

  for (let value = 0; value <= maxValue; value += 1) {
    const option = document.createElement("div");
    option.className = "wheel-option";
    option.textContent = String(value).padStart(2, "0");

    option.addEventListener("click", () => {
      setWheelValue(wheel, value);
      updateTimeFromWheels();
    });

    wheel.appendChild(option);
  }

  const bottomSpacer = document.createElement("div");
  bottomSpacer.className = "wheel-spacer";
  wheel.appendChild(bottomSpacer);

  setWheelValue(wheel, initialValue);
}

function getSettingSeconds() {
  return hours * 3600 + minutes * 60 + seconds;
}

function updateTimeFromWheels() {
  if (isRunning) return;

  hours = getWheelValue(hoursWheel);
  minutes = getWheelValue(minutesWheel);
  seconds = getWheelValue(secondsWheel);

  remainingSeconds = getSettingSeconds();
  updateTimerDisplay();

  if (selectedTodoId !== null) {
    const todo = todos.find((item) => item.id === selectedTodoId);

    if (todo) {
      todo.durationSeconds = remainingSeconds;
      saveTodos();
      renderTodos();
    }
  }

  timerStatus.textContent = "";
}

function setTimerSetting(totalSeconds) {
  const parts = secondsToParts(totalSeconds);

  hours = Math.min(parts.hours, 23);
  minutes = parts.minutes;
  seconds = parts.seconds;

  setWheelValue(hoursWheel, hours);
  setWheelValue(minutesWheel, minutes);
  setWheelValue(secondsWheel, seconds);

  remainingSeconds = hours * 3600 + minutes * 60 + seconds;
  updateTimerDisplay();
}

function updateTimerDisplay() {
  timerDisplay.textContent = formatTime(remainingSeconds);
}

function updateTimerButtons() {
  startButton.disabled = isRunning;
  pauseButton.disabled = !isRunning;
}

function updateSelectedTaskLabel() {
  const todo = todos.find((item) => item.id === selectedTodoId);

  if (todo) {
    selectedTaskLabel.textContent = `選択中のToDo：${todo.text}`;
  } else {
    selectedTodoId = null;
    selectedTaskLabel.textContent = "選択中のToDo：なし（通常タイマー）";
  }
}

function selectTodo(id) {
  const todo = todos.find((item) => item.id === id);
  if (!todo) return;

  if (isRunning) {
    timerStatus.textContent =
      "タイマーを一時停止してからToDoを選択してください。";
    return;
  }

  selectedTodoId = id;
  setTimerSetting(todo.durationSeconds);
  updateSelectedTaskLabel();

  timerStatus.textContent = "選択したToDoの時間をセットしました。";
  renderTodos();
}

function renderTodos() {
  todoList.innerHTML = "";
  emptyMessage.hidden = todos.length > 0;

  todos.forEach((todo, index) => {
    const item = document.createElement("li");
    item.className = "todo-item";
    item.dataset.id = todo.id;
    item.draggable = true;

    if (todo.completed) item.classList.add("completed");

    const dragHandle = document.createElement("span");
    dragHandle.className = "drag-handle";
    dragHandle.textContent = "☰";
    dragHandle.title = "ドラッグして並べ替え";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "todo-check";
    checkbox.checked = todo.completed;
    checkbox.setAttribute("aria-label", `${todo.text}を完了にする`);

    checkbox.addEventListener("change", () => {
      todo.completed = checkbox.checked;
      saveTodos();
      renderTodos();
    });

    const text = document.createElement("span");
    text.className = "todo-text";
    text.textContent = todo.text;

    const timeControls = document.createElement("div");
    timeControls.className = "todo-time";

    const taskParts = secondsToParts(todo.durationSeconds);

    const timeInputs = [
      { label: "時", value: taskParts.hours, max: 23, unit: "hours" },
      { label: "分", value: taskParts.minutes, max: 59, unit: "minutes" },
      { label: "秒", value: taskParts.seconds, max: 59, unit: "seconds" }
    ];

    timeInputs.forEach((part) => {
      const label = document.createElement("label");
      label.textContent = part.label;

      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.max = String(part.max);
      input.step = "1";
      input.value = String(part.value);
      input.setAttribute("aria-label", `${todo.text}の${part.label}`);

      input.addEventListener("change", () => {
        const value = Math.max(
          0,
          Math.min(part.max, Math.floor(Number(input.value) || 0))
        );

        input.value = String(value);

        const current = secondsToParts(todo.durationSeconds);
        current[part.unit] = value;

        todo.durationSeconds =
          current.hours * 3600 +
          current.minutes * 60 +
          current.seconds;

        saveTodos();

        if (selectedTodoId === todo.id && !isRunning) {
          setTimerSetting(todo.durationSeconds);
        }
      });

      label.appendChild(input);
      timeControls.appendChild(label);
    });

    const selectButton = document.createElement("button");
    selectButton.type = "button";
    selectButton.className = "todo-select";
    selectButton.textContent =
      selectedTodoId === todo.id ? "選択中" : "選択";

    selectButton.addEventListener("click", () => {
      selectTodo(todo.id);
    });

    const upButton = document.createElement("button");
    upButton.type = "button";
    upButton.className = "todo-move";
    upButton.textContent = "↑";
    upButton.title = "上へ移動";
    upButton.disabled = index === 0;
    upButton.addEventListener("click", () => {
      moveTodo(index, -1);
    });

    const downButton = document.createElement("button");
    downButton.type = "button";
    downButton.className = "todo-move";
    downButton.textContent = "↓";
    downButton.title = "下へ移動";
    downButton.disabled = index === todos.length - 1;
    downButton.addEventListener("click", () => {
      moveTodo(index, 1);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "todo-delete";
    deleteButton.textContent = "削除";
    deleteButton.addEventListener("click", () => {
      deleteTodo(todo.id);
    });

    item.append(
      dragHandle,
      checkbox,
      text,
      timeControls,
      selectButton,
      upButton,
      downButton,
      deleteButton
    );

    item.addEventListener("dragstart", (event) => {
      draggedTodoId = todo.id;
      item.classList.add("dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", todo.id);
    });

    item.addEventListener("dragend", () => {
      draggedTodoId = null;
      item.classList.remove("dragging");

      todoList.querySelectorAll(".todo-item").forEach((row) => {
        row.classList.remove("drag-over");
      });
    });

    item.addEventListener("dragover", (event) => {
      event.preventDefault();

      if (draggedTodoId && draggedTodoId !== todo.id) {
        item.classList.add("drag-over");
      }
    });

    item.addEventListener("dragleave", () => {
      item.classList.remove("drag-over");
    });

    item.addEventListener("drop", (event) => {
      event.preventDefault();
      item.classList.remove("drag-over");

      const fromId =
        draggedTodoId || event.dataTransfer.getData("text/plain");

      if (!fromId || fromId === todo.id) return;

      const fromIndex = todos.findIndex((entry) => entry.id === fromId);
      const toIndex = todos.findIndex((entry) => entry.id === todo.id);

      if (fromIndex < 0 || toIndex < 0) return;

      const [moved] = todos.splice(fromIndex, 1);
      todos.splice(toIndex, 0, moved);

      saveTodos();
      renderTodos();
    });

    todoList.appendChild(item);
  });

  updateSelectedTaskLabel();
}

function moveTodo(index, direction) {
  const newIndex = index + direction;
  if (newIndex < 0 || newIndex >= todos.length) return;

  const [item] = todos.splice(index, 1);
  todos.splice(newIndex, 0, item);

  saveTodos();
  renderTodos();
}

function deleteTodo(id) {
  todos = todos.filter((todo) => todo.id !== id);

  if (selectedTodoId === id) {
    selectedTodoId = null;

    if (!isRunning) {
      setTimerSetting(25 * 60);
    }
  }

  saveTodos();
  renderTodos();
}

function startTimer() {
  if (isRunning) return;

  if (remainingSeconds <= 0) {
    remainingSeconds = getSettingSeconds();
  }

  if (remainingSeconds <= 0) {
    timerStatus.textContent = "1秒以上の時間を設定してください。";
    return;
  }

  endTime = Date.now() + remainingSeconds * 1000;
  isRunning = true;

  timerStatus.textContent = "タイマーを実行中です。";
  updateTimerButtons();

  timerInterval = setInterval(tick, 200);
  tick();
}

function tick() {
  if (!isRunning || endTime === null) return;

  remainingSeconds = Math.max(
    0,
    Math.ceil((endTime - Date.now()) / 1000)
  );

  updateTimerDisplay();

  if (remainingSeconds <= 0) {
    finishTimer();
  }
}

function pauseTimer() {
  if (!isRunning) return;

  tick();
  if (!isRunning) return;

  clearInterval(timerInterval);
  timerInterval = null;

  isRunning = false;
  endTime = null;

  updateTimerButtons();
  timerStatus.textContent = "一時停止中です。";
}

function resetTimer() {
  clearInterval(timerInterval);
  timerInterval = null;

  isRunning = false;
  endTime = null;

  selectedTodoId = null;
  setTimerSetting(25 * 60);

  updateSelectedTaskLabel();
  updateTimerButtons();

  timerStatus.textContent = "タイマーをリセットしました。";
}

function finishTimer() {
  clearInterval(timerInterval);
  timerInterval = null;

  isRunning = false;
  endTime = null;
  remainingSeconds = 0;

  updateTimerDisplay();
  updateTimerButtons();

  const selectedTodo = todos.find(
    (todo) => todo.id === selectedTodoId
  );

  if (selectedTodo) {
    // 毎回、その時点で選択されているToDoについて確認する
    pendingDeleteTodoId = selectedTodo.id;
    confirmOverlay.hidden = false;
    confirmYes.focus();

    timerStatus.textContent = "タイマーが終了しました。";
  } else {
    selectedTodoId = null;
    updateSelectedTaskLabel();

    timerStatus.textContent = "タイマーが終了しました。";
  }
}

function closeDeleteConfirmation() {
  confirmOverlay.hidden = true;
  pendingDeleteTodoId = null;
}

todoForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = todoInput.value.trim();
  if (!text) return;

  todos.push({
    id: createId(),
    text,
    completed: false,
    durationSeconds: 25 * 60
  });

  saveTodos();
  renderTodos();

  todoInput.value = "";
  todoInput.focus();
});

startButton.addEventListener("click", startTimer);
pauseButton.addEventListener("click", pauseTimer);
resetButton.addEventListener("click", resetTimer);

// YES：選択中のToDoを削除する
confirmYes.addEventListener("click", () => {
  const idToDelete = pendingDeleteTodoId;

  closeDeleteConfirmation();

  if (idToDelete !== null) {
    deleteTodo(idToDelete);
  }

  selectedTodoId = null;
  updateSelectedTaskLabel();

  timerStatus.textContent = "ToDoを削除しました。";
});

// NO：ToDoを残し、選択状態も維持する
confirmNo.addEventListener("click", () => {
  closeDeleteConfirmation();

  // selectedTodoIdを解除しないことが重要
  updateSelectedTaskLabel();

  timerStatus.textContent = "ToDoは残しました。";
});

[hoursWheel, minutesWheel, secondsWheel].forEach((wheel) => {
  let scrollTimeout = null;

  wheel.addEventListener("scroll", () => {
    updateWheelHighlight(wheel);

    clearTimeout(scrollTimeout);

    scrollTimeout = setTimeout(() => {
      const value = getWheelValue(wheel);
      setWheelValue(wheel, value);
      updateTimeFromWheels();
    }, 120);
  });

  wheel.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;

    event.preventDefault();

    const direction = event.key === "ArrowUp" ? -1 : 1;
    const current = getWheelValue(wheel);
    const max = wheel.querySelectorAll(".wheel-option").length - 1;

    const next = Math.max(0, Math.min(max, current + direction));

    setWheelValue(wheel, next);
    updateTimeFromWheels();
  });
});

createWheel(hoursWheel, 23, 0);
createWheel(minutesWheel, 59, 25);
createWheel(secondsWheel, 59, 0);

setTimerSetting(25 * 60);
updateTimerButtons();
renderTodos();
