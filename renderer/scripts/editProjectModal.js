// "Edit Project" modal: lets the user change a project's name, folder,
// command, port, or group after it's been added. Reuses the same
// port/script detection chips as the add-project form.

let editingProjectId = null;

function openEditModal(id) {
  const project = projects.find((p) => p.id === id);
  if (!project) return;
  editingProjectId = id;

  document.getElementById('editName').value = project.name;
  document.getElementById('editPath').value = project.path;
  document.getElementById('editCommand').value = [project.command, ...project.args].join(' ');
  document.getElementById('editPort').value = project.port || '';
  document.getElementById('editGroup').value = project.group || '';
  document.getElementById('editScriptSuggest').innerHTML = '';
  document.getElementById('editPortSuggest').innerHTML = '';

  document.getElementById('editOverlay').classList.add('show');
}

function closeEditModal() {
  document.getElementById('editOverlay').classList.remove('show');
  editingProjectId = null;
}

document.getElementById('editCancel').addEventListener('click', closeEditModal);

document.getElementById('editBrowse').addEventListener('click', async () => {
  const folder = await window.api.pickFolder();
  if (!folder) return;
  document.getElementById('editPath').value = folder;
  await runFolderDetection(
    folder,
    document.getElementById('editPortSuggest'),
    document.getElementById('editPort'),
    document.getElementById('editScriptSuggest'),
    document.getElementById('editCommand')
  );
});

document.getElementById('editPath').addEventListener('blur', async (e) => {
  const folder = e.target.value.trim();
  if (!folder) return;
  await runFolderDetection(
    folder,
    document.getElementById('editPortSuggest'),
    document.getElementById('editPort'),
    document.getElementById('editScriptSuggest'),
    document.getElementById('editCommand')
  );
});

document.getElementById('editSave').addEventListener('click', async () => {
  const id = editingProjectId;
  const name = document.getElementById('editName').value.trim();
  const folderPath = document.getElementById('editPath').value.trim();
  const commandLine = document.getElementById('editCommand').value.trim();
  const port = document.getElementById('editPort').value.trim();
  const group = document.getElementById('editGroup').value.trim();

  if (!folderPath || !commandLine) {
    await showAlert('Folder Path and Command are required.');
    return;
  }

  await window.api.updateProject({ id, name: name || folderPath, folderPath, commandLine, port, group });
  closeEditModal();
  await refreshProjects();
  if (projectViewMode === 'detail' && activeId === id) {
    await selectProject(id);
  }
});
