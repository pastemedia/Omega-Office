param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference = 'Stop'
Import-Module "$PSHOME/Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1" -ErrorAction Stop
$id = $env:OMEGA_SIGN_THUMBPRINT
if ($id -notmatch '^[a-fA-F0-9]{40}$') { throw 'Expected a Windows code signing certificate thumbprint.' }
$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Thumbprint -eq $id -and $_.HasPrivateKey }
if (!$cert) { throw 'Signing identity unavailable.' }
$signature = Set-AuthenticodeSignature -LiteralPath $File -Certificate $cert -HashAlgorithm SHA256 -TimestampServer 'http://timestamp.digicert.com'
$check = Get-AuthenticodeSignature -LiteralPath $File
if ($signature.Status -ne 'Valid' -or $check.Status -ne 'Valid' -or $check.SignerCertificate.Thumbprint -ne $id -or !$check.TimeStamperCertificate) { throw 'Signature or timestamp verification failed.' }
