# One-use preview signing. Never add this identity to a trust store.
param([string]$App, [string]$TestDirectory)
$ErrorActionPreference = 'Stop'
# A caller using PowerShell 7 can pass module paths incompatible with Windows
# PowerShell. Use the system certificate provider in both signing processes.
$env:PSModulePath = "$PSHOME\Modules"
Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Security\Microsoft.PowerShell.Security.psd1" -ErrorAction Stop
if ($env:OMEGA_SIGN_THUMBPRINT) { throw 'Production signing and preview signing cannot be combined.' }
$subject = 'CN=Omega Office Self-Signed Preview'
function Sign-Preview([string]$Path, $Cert) {
    if (!$Cert -or $Cert.Subject -ne $subject -or $Cert.Issuer -ne $subject -or !$Cert.HasPrivateKey) {
        throw 'Missing preview signing key.'
    }
    $sdk = "${env:ProgramFiles(x86)}\Windows Kits\10\bin"
    $tool = Get-ChildItem "$sdk\10.*\x64\signtool.exe" | Sort-Object FullName -Descending | Select-Object -First 1
    if (!$tool) { throw 'Install the Windows SDK signing tools.' }
    & $tool.FullName sign /fd SHA256 /s My /sha1 $Cert.Thumbprint $Path
    if ($LASTEXITCODE) { throw 'Preview signing failed.' }
    $check = Get-AuthenticodeSignature -LiteralPath $Path
    if ($check.SignerCertificate.Thumbprint -ne $Cert.Thumbprint -or $check.Status -notin @('NotTrusted','UnknownError')) {
        throw "Expected an untrusted preview signature on $Path, got $($check.Status)"
    }
}
if ($App) {
    if ($env:OMEGA_PREVIEW_ID -notmatch '^[A-Fa-f0-9]{40}$') { throw 'Expected temporary signing identity.' }
    Sign-Preview $App (Get-Item "Cert:\CurrentUser\My\$env:OMEGA_PREVIEW_ID")
    return
}
if ($env:OMEGA_PREVIEW_ID) { throw 'Nested preview signing is disabled.' }
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject $subject -CertStoreLocation Cert:\CurrentUser\My -KeyExportPolicy NonExportable -KeyLength 3072 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddYears(1)
try {
    $env:OMEGA_PREVIEW_ID = $cert.Thumbprint
    if ($TestDirectory) {
        # Only sign disposable copies in CI. Leave the normal build untouched.
        $out = $TestDirectory
        Copy-Item 'release/win-unpacked/Omega Office.exe' "$out/Omega Office.exe"
        Copy-Item 'release/OmegaOffice-Setup.exe' "$out/OmegaOffice-Setup.exe"
        & $PSCommandPath -App "$out/Omega Office.exe"
        $program = "$out/Omega Office.exe"
    } else {
        $out = 'release'
        & npm.cmd run win
        if ($LASTEXITCODE) { throw 'Windows build failed.' }
        $program = 'release/win-unpacked/Omega Office.exe'
    }
    Sign-Preview "$out/OmegaOffice-Setup.exe" $cert
    if ((Get-AuthenticodeSignature -LiteralPath $program).SignerCertificate.Thumbprint -ne $cert.Thumbprint) {
        throw 'Application and installer preview identities differ.'
    }
    Export-Certificate -Cert $cert -FilePath "$out/OmegaOffice-Preview.cer" | Out-Null
    Get-FileHash -Algorithm SHA256 -LiteralPath "$out/OmegaOffice-Preview.cer",$program,"$out/OmegaOffice-Setup.exe" | Format-List
} finally {
    Remove-Item Env:OMEGA_PREVIEW_ID -ErrorAction SilentlyContinue
    Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)" -DeleteKey -Force
}
