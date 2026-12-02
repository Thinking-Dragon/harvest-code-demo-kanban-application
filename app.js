(() => {
  const COLUMN_DEFINITIONS = [
    { id: 'todo', title: 'To Do' },
    { id: 'in-progress', title: 'In Progress' },
    { id: 'done', title: 'Done' }
  ];

  const INITIAL_STATE = {
    tasks: []
  };

  class Task {
    constructor({ id, title, status }) {
      this.id = id;
      this.title = title;
      this.status = status;
    }
  }

  class TaskRepository {
    constructor(initialTasks) {
      this.tasks = [...initialTasks];
    }

    nextId() {
      if (this.tasks.length === 0) {
        return 1;
      }

      const maxId = this.tasks.reduce((value, task) => Math.max(value, task.id), 0);
      return maxId + 1;
    }

    findAll() {
      return [...this.tasks];
    }

    save(task) {
      this.tasks = [...this.tasks, task];
      return task;
    }

    update(taskToUpdate) {
      this.tasks = this.tasks.map((task) => (task.id === taskToUpdate.id ? taskToUpdate : task));
      return taskToUpdate;
    }

    remove(taskId) {
      this.tasks = this.tasks.filter((task) => task.id !== taskId);
    }
  }

  class BoardService {
    constructor(repository, columns) {
      this.repository = repository;
      this.columns = columns;
    }

    getBoard() {
      return this.columns.map((column) => ({
        ...column,
        tasks: this.repository.findAll().filter((task) => task.status === column.id)
      }));
    }

    addTask(title) {
      const normalizedTitle = title.trim();

      if (normalizedTitle.length === 0) {
        return { success: false, reason: 'Task title cannot be empty' };
      }

      const task = new Task({
        id: this.repository.nextId(),
        title: normalizedTitle,
        status: this.columns[0].id
      });

      this.repository.save(task);
      return { success: true, task };
    }

    moveTask(taskId, direction) {
      const currentTask = this.repository.findAll().find((task) => task.id === taskId);
      if (!currentTask) {
        return;
      }

      const currentColumnIndex = this.columns.findIndex((column) => column.id === currentTask.status);
      const nextColumnIndex = currentColumnIndex + direction;

      if (nextColumnIndex < 0 || nextColumnIndex >= this.columns.length) {
        return;
      }

      const updatedTask = new Task({
        ...currentTask,
        status: this.columns[nextColumnIndex].id
      });

      this.repository.update(updatedTask);
    }

    deleteTask(taskId) {
      this.repository.remove(taskId);
    }
  }

  class TaskElementFactory {
    constructor(taskTemplate, columns) {
      this.taskTemplate = taskTemplate;
      this.columns = columns;
    }

    create(task, handlers) {
      const fragment = this.taskTemplate.content.cloneNode(true);
      const taskElement = fragment.querySelector('.task');
      const titleElement = fragment.querySelector('.task__title');
      const actionsContainer = fragment.querySelector('.task__actions');

      taskElement.dataset.taskId = String(task.id);
      titleElement.textContent = task.title;

      const columnIndex = this.columns.findIndex((column) => column.id === task.status);
      if (columnIndex > 0) {
        actionsContainer.appendChild(
          this.createButton('Move Left', 'task__button', () => handlers.onMove(task.id, -1))
        );
      }

      if (columnIndex < this.columns.length - 1) {
        actionsContainer.appendChild(
          this.createButton('Move Right', 'task__button', () => handlers.onMove(task.id, 1))
        );
      }

      actionsContainer.appendChild(
        this.createButton('Delete', 'task__button task__button--danger', () => handlers.onDelete(task.id))
      );

      return fragment;
    }

    createButton(label, className, onClick) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = label;
      button.addEventListener('click', onClick);
      return button;
    }
  }

  class BoardRenderer {
    constructor({
      boardElement,
      columnTemplate,
      taskFactory,
      taskForm,
      taskInput,
      columns,
      onAddTask,
      onMoveTask,
      onDeleteTask
    }) {
      this.boardElement = boardElement;
      this.columnTemplate = columnTemplate;
      this.taskFactory = taskFactory;
      this.taskForm = taskForm;
      this.taskInput = taskInput;
      this.columns = columns;
      this.onAddTask = onAddTask;
      this.onMoveTask = onMoveTask;
      this.onDeleteTask = onDeleteTask;
    }

    bindEvents() {
      this.taskForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const result = this.onAddTask(this.taskInput.value);

        if (!result.success) {
          this.taskInput.setCustomValidity(result.reason);
          this.taskInput.reportValidity();
          return;
        }

        this.taskInput.setCustomValidity('');
        this.taskInput.value = '';
      });

      this.taskInput.addEventListener('input', () => {
        this.taskInput.setCustomValidity('');
      });
    }

    render(boardColumns) {
      const columnMap = this.createColumnMap();
      this.boardElement.replaceChildren(...columnMap.values());

      boardColumns.forEach((column) => {
        const columnElement = columnMap.get(column.id);
        const tasksContainer = columnElement.querySelector('.column__tasks');
        const countElement = columnElement.querySelector('.column__count');

        countElement.textContent = `${column.tasks.length} task${column.tasks.length === 1 ? '' : 's'}`;

        const taskNodes = column.tasks.map((task) =>
          this.taskFactory.create(task, {
            onMove: this.onMoveTask,
            onDelete: this.onDeleteTask
          })
        );

        tasksContainer.replaceChildren(...taskNodes);
      });
    }

    createColumnMap() {
      return new Map(
        this.columns.map((column) => {
          const fragment = this.columnTemplate.content.cloneNode(true);
          const columnElement = fragment.querySelector('.column');
          const titleElement = fragment.querySelector('.column__title');

          columnElement.dataset.columnId = column.id;
          titleElement.textContent = column.title;

          return [column.id, columnElement];
        })
      );
    }
  }

  class BoardController {
    constructor(service, renderer) {
      this.service = service;
      this.renderer = renderer;
    }

    initialize() {
      this.renderer.bindEvents();
      this.render();
    }

    addTask(title) {
      const result = this.service.addTask(title);

      if (result.success) {
        this.render();
      }

      return result;
    }

    moveTask(taskId, direction) {
      this.service.moveTask(taskId, direction);
      this.render();
    }

    deleteTask(taskId) {
      this.service.deleteTask(taskId);
      this.render();
    }

    render() {
      this.renderer.render(this.service.getBoard());
    }
  }

  function createApplication() {
    const boardElement = document.querySelector('#board');
    const taskForm = document.querySelector('#task-form');
    const taskInput = document.querySelector('#task-title');
    const columnTemplate = document.querySelector('#column-template');
    const taskTemplate = document.querySelector('#task-template');

    const repository = new TaskRepository(INITIAL_STATE.tasks);
    const service = new BoardService(repository, COLUMN_DEFINITIONS);
    const taskFactory = new TaskElementFactory(taskTemplate, COLUMN_DEFINITIONS);

    let controller;

    const renderer = new BoardRenderer({
      boardElement,
      columnTemplate,
      taskFactory,
      taskForm,
      taskInput,
      columns: COLUMN_DEFINITIONS,
      onAddTask: (title) => controller.addTask(title),
      onMoveTask: (taskId, direction) => controller.moveTask(taskId, direction),
      onDeleteTask: (taskId) => controller.deleteTask(taskId)
    });

    controller = new BoardController(service, renderer);
    controller.initialize();
  }

  createApplication();
})();
