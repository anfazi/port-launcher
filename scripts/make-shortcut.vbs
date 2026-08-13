' Creates a "Port Launcher" shortcut on the Desktop. Runs automatically from
' launcher.bat on first run (see the repo root), so you normally don't need
' to run this yourself - only if you moved the project folder and need to
' regenerate the shortcut with the new path, or deleted the old one.
'
' The shortcut's target is wscript.exe (a real .exe) running start-hidden.vbs,
' instead of pointing at launcher.bat directly, because Windows only allows
' pinning shortcuts whose target is a real .exe to the taskbar.

Dim fso, scriptDir, appRoot, shell, shortcut, desktopPath

Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
appRoot = fso.GetParentFolderName(scriptDir)

Set shell = CreateObject("WScript.Shell")
desktopPath = shell.SpecialFolders("Desktop")

Set shortcut = shell.CreateShortcut(desktopPath & "\Port Launcher.lnk")
shortcut.TargetPath = "wscript.exe"
shortcut.Arguments = """" & scriptDir & "\start-hidden.vbs"""
shortcut.WorkingDirectory = appRoot
shortcut.Description = "Port Launcher - manage & run project commands"
' Use a generic "gear/app" icon bundled with Windows itself (shell32.dll icon 137)
shortcut.IconLocation = "%SystemRoot%\System32\shell32.dll,137"
shortcut.Save
