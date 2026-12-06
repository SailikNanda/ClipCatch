Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$process = Get-Process clipcatch -ErrorAction Stop | Where-Object { $_.MainWindowTitle -ne "" } | Select-Object -First 1
$root = [System.Windows.Automation.AutomationElement]::RootElement
$condition = New-Object System.Windows.Automation.PropertyCondition(
  [System.Windows.Automation.AutomationElement]::ProcessIdProperty,
  $process.Id
)
$window = $root.FindFirst([System.Windows.Automation.TreeScope]::Children, $condition)
if (-not $window) { "Window not found for process $($process.Id)"; exit 1 }
"WINDOW: $($window.Current.Name) ($($window.Current.ClassName))"
$all = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
"ELEMENTS: $($all.Count)"
$count = 0
foreach ($element in $all) {
  $count++
  if ($count -gt 120) { break }
  $type = $element.Current.ControlType.ProgrammaticName -replace "ControlType\.", ""
  $name = $element.Current.Name
  if ($name.Length -gt 90) { $name = $name.Substring(0, 90) + "…" }
  "{0,3} | {1,-12} | {2}" -f $count, $type, $name
}
