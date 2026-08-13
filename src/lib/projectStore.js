// Persistence + CRUD for the user's project list. Project data is stored
// permanently in userData (persists after app is closed).

const path = require('path');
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

function add({ name, folderPath, commandLine, port }) {
  const parts = commandLine.trim().split(/\s+/);
  const command = parts[0];
  const args = parts.slice(1);

  const project = {
    id: 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    name: name || folderPath,
    path: folderPath,
    command,
    args,
    port: port ? Number(port) : null,
  };
  projects.push(project);
  save();
  return project;
}

function update({ id, port }) {
  const project = findById(id);
  if (!project) return null;
  project.port = port ? Number(port) : null;
  save();
  return project;
}

function remove(id) {
  projects = projects.filter((p) => p.id !== id);
  save();
}

module.exports = { list, findById, add, update, remove };
