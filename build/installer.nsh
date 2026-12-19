; 옛 수제 설치본(2.1.0, installer.nsi로 만든 것)이 남긴 폴더·시작메뉴·등록 항목을 정리한다.
; 대화 기록·테마는 %APPDATA%에 있어서 건드리지 않는다. 바탕화면 아이콘은 같은 이름이라 새 설치본이 덮어쓴다.
!macro customInit
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\AntigravityBeginner\AntigravityBeginner.exe"
    nsExec::Exec 'taskkill /F /IM AntigravityBeginner.exe'
    RMDir /r "$LOCALAPPDATA\Programs\AntigravityBeginner"
  ${EndIf}
  RMDir /r "$SMPROGRAMS\안티그래비티 초짜 운전석"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AntigravityBeginner"
!macroend
