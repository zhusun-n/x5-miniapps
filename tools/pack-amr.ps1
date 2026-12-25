[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Original,
    [Parameter(Mandatory)][string]$Output,
    [Parameter(Mandatory)][string]$AppName,
    [Parameter(Mandatory)][string]$Version,
    [string]$Lib,
    [string]$LibraryEntry
)
$ErrorActionPreference = 'Stop'
if ([bool]$Lib -ne [bool]$LibraryEntry) {
    throw 'Specify both Lib and LibraryEntry when replacing a native library.'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$inputZip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path $Original).Path)
$target = [IO.Path]::GetFullPath($Output)
$targetZip = [IO.Compression.ZipFile]::Open($target, [IO.Compression.ZipArchiveMode]::Create)
try {
    $reader = [IO.StreamReader]::new($inputZip.GetEntry('manifest.json').Open())
    $manifest = $reader.ReadToEnd() | ConvertFrom-Json -AsHashtable
    $reader.Dispose()
    $manifest.appName = $AppName
    $manifest.version = $Version
    if ($Lib) {
        $bytes = [IO.File]::ReadAllBytes((Resolve-Path $Lib).Path)
        $manifest.cert[$LibraryEntry] = @{
            size = $bytes.Length
            md5 = [Convert]::ToHexString([Security.Cryptography.MD5]::HashData($bytes)).ToLowerInvariant()
        }
    }
    foreach ($entry in $inputZip.Entries) {
        if ($entry.FullName -eq 'manifest.json' -or ($Lib -and $entry.FullName -eq $LibraryEntry)) { continue }
        $newEntry = $targetZip.CreateEntry($entry.FullName, [IO.Compression.CompressionLevel]::Optimal)
        $source = $entry.Open()
        $destination = $newEntry.Open()
        try {
            $source.CopyTo($destination)
        } finally {
            $source.Dispose()
            $destination.Dispose()
        }
    }
    if ($Lib) {
        $newEntry = $targetZip.CreateEntry($LibraryEntry, [IO.Compression.CompressionLevel]::Optimal)
        $stream = $newEntry.Open()
        try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
    }
    $newEntry = $targetZip.CreateEntry('manifest.json', [IO.Compression.CompressionLevel]::Optimal)
    $writer = [IO.StreamWriter]::new($newEntry.Open(), [Text.UTF8Encoding]::new($false))
    try { $writer.Write(($manifest | ConvertTo-Json -Depth 50)) } finally { $writer.Dispose() }
} finally {
    $targetZip.Dispose()
    $inputZip.Dispose()
}
Get-Item -LiteralPath $target
