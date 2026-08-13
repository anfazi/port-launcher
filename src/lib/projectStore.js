// Persistence + CRUD for the user's project list. Project data is stored
// permanently in userData (persists after app is closed).

const path = require('node:path');
const { app } = require('electron');
const { readJson, writeJson } = require('./jsonStore');

const dataFile = path.join(app.getPath('userData'), 'projects.json');

let projects = readJson(dataFile, []);

function save() {
  writeJson(dataFile, projects);
}

function list() {
  return projects;
}

function findById(id) {
  return projects.find((p) => p.id === id);
}

function splitCommandLine(commandLine) {
  const parts = commandLine.trim().split(/\s+/);
  return { command: parts[0], args: parts.slice(1) };
}

function add({ name, folderPath, commandLine, port, group }) {
  const { command, args } = splitCommandLine(commandLine);

  const project = {
    id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    name: name || folderPath,
    path: folderPath,
    command,
    args,
    port: port ? Number(port) : null,
    group: (group || '').trim(),
  };
  projects.push(project);
  save();
  return project;
}

// Partial update: only fields present in `changes` are touched, so the same
// handler serves both the "quick set port" prompt and the full Edit Project
// form.
function update({ id, name, folderPath, commandLine, port, group }) {
  const project = findById(id);
  if (!project) return null;

  if (name !== undefined) project.name = name || project.path;
  if (folderPath !== undefined) project.path = folderPath;
  if (commandLine !== undefined) Object.assign(project, splitCommandLine(commandLine));
  if (port !== undefined) project.port = port ? Number(port) : null;
  if (group !== undefined) project.group = (group || '').trim();

  save();
  return project;
}

function remove(id) {
  projects = projects.filter((p) => p.id !== id);
  save();
}

function listGroups() {
  return [...new Set(projects.map((p) => p.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

module.exports = { list, findById, add, update, remove, listGroups };
