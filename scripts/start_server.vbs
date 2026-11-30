Set WshShell = CreateObject("WScript.Shell")
' Get current script directory
Dim strPath
strPath = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
' Run start-crest.bat headlessly (hidden window)
WshShell.Run "cmd /c """ & strPath & "\..\start-crest.bat""", 0, False
