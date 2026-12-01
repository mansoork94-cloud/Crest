; Inno Setup Script for CREST Project Solutions
; Download Inno Setup from https://jrsoftware.org/isinfo.php to compile into CREST_Setup_v1.0.exe

[Setup]
AppId={{D37E88A1-9456-4E8B-B03F-3F1C4E72B709}
AppName=CREST Project Solutions
AppVersion=1.0.0
AppPublisher=CREST Team
DefaultDirName={autopf}\CREST Project Solutions
DefaultGroupName=CREST Project Solutions
DisableProgramGroupPage=yes
OutputDir=dist
OutputBaseFilename=CREST_Setup_v1.0
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: ".*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs; Excludes: "node_modules, .git, .next, build, dist"
Source: "build\*"; DestDir: "{app}\build"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "node_modules\*"; DestDir: "{app}\node_modules"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\CREST Project Solutions"; Filename: "{app}\scripts\start_server.vbs"; IconFilename: "{app}\public\favicon.ico"
Name: "{group}\Configure Server Port"; Filename: "{app}\configure-port.bat"
Name: "{group}\Stop CREST Server"; Filename: "{app}\scripts\stop_server.bat"
Name: "{group}\{cm:UninstallProgram,CREST Project Solutions}"; Filename: "{uninsexe}"
Name: "{autodesktop}\CREST Project Solutions"; Filename: "{app}\scripts\start_server.vbs"; IconFilename: "{app}\public\favicon.ico"; Tasks: desktopicon

[Run]
Filename: "cmd.exe"; Parameters: "/c ""{app}\setup-new-computer.bat"""; Description: "Initialize local database and launch CREST"; Flags: postinstall shellexec runascurrentuser
