import { TodoItem } from '../types';
import {
  readStorageItemWithSolventlessFallback,
  SOLVENTLESS_TODOS_KEY,
  TODOS_KEY,
} from './webSnapshotStorage';

const memoryStorageAdapter = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: (key: string) => localStorage.removeItem(key),
};

export const loadTodos = (): TodoItem[] => {
  try {
    const stored = readStorageItemWithSolventlessFallback(
      memoryStorageAdapter,
      TODOS_KEY,
      SOLVENTLESS_TODOS_KEY,
    );
    if (!stored) return [];
    return JSON.parse(stored);
  } catch (error) {
    console.error('Failed to load todos:', error);
    return [];
  }
};

export const saveTodos = (todos: TodoItem[]): void => {
  try {
    localStorage.setItem(TODOS_KEY, JSON.stringify(todos));
  } catch (error) {
    console.error('Failed to save todos:', error);
  }
};

export const addTodo = (text: string): TodoItem => {
  const todos = loadTodos();
  const newTodo: TodoItem = {
    id: crypto.randomUUID(),
    text,
    completed: false,
    createdAt: new Date().toISOString()
  };
  todos.push(newTodo);
  saveTodos(todos);
  return newTodo;
};

export const toggleTodo = (id: string): void => {
  const todos = loadTodos();
  const todo = todos.find(t => t.id === id);
  if (todo) {
    todo.completed = !todo.completed;
    saveTodos(todos);
  }
};

export const deleteTodo = (id: string): void => {
  const todos = loadTodos();
  const filtered = todos.filter(t => t.id !== id);
  saveTodos(filtered);
};
