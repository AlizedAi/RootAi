@echo off
setlocal
set DIR=%~dp0
if "%DIR%"=="" set DIR=.
set APP_BASE_NAME=%~n0
set APP_HOME=%DIR%
if defined JAVA_HOME goto findJavaFromJavaHome
set JAVA_EXE=java.exe
%JAVA_EXE% -version >NUL 2>&1
if "%ERRORLEVEL%"=="0" goto execute
echo ERROR: JAVA_HOME is not set and no java command could be found in PATH. 1>&2
goto fail
:findJavaFromJavaHome
set JAVA_HOME=%JAVA_HOME:"=%
set JAVA_EXE=%JAVA_HOME%\bin\java.exe
if exist "%JAVA_EXE%" goto execute
echo ERROR: JAVA_HOME points to an invalid Java installation: %JAVA_HOME% 1>&2
goto fail
:execute
"%JAVA_EXE%" "-Xmx64m" "-Xms64m" "-Dorg.gradle.appname=%APP_BASE_NAME%" -classpath "%APP_HOME%\gradle\wrapper\gradle-wrapper.jar" org.gradle.wrapper.GradleWrapperMain %*
if "%ERRORLEVEL%"=="0" goto end
:fail
set EXIT_CODE=%ERRORLEVEL%
if "%EXIT_CODE%"=="0" set EXIT_CODE=1
exit /b %EXIT_CODE%
:end
endlocal

[executed on device: Aliz (8b723b7e-405a-47e6-b04e-c17fd38150ce)]