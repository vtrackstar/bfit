# Review-only owner helper. Run only on the previously verified encrypted
# Windows workspace, with the original installed GPG keyring available.
# No hosted connection, new database dump, migration, restore or release.
[CmdletBinding()]
param(
    [string]$Source = (Join-Path $env:USERPROFILE 'Downloads\bfit.dump.gpg'),
    [switch]$EncryptedWorkspaceConfirmed
)
$ErrorActionPreference = 'Stop'
if (-not $EncryptedWorkspaceConfirmed) { throw 'HOLD: confirm the local workspace is encrypted before running.' }
$expectedCipher = 'CFFBA4113FEF4E2734459EDEBC1941B43187FA3EDB22039E7492A552236CA612'
$expectedDump = '7825F7E6A92DD5680ECB914BFB4C40C2207C83426B2FAC1C21FA29C146B45031'
$pg = 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe'
if (-not (Test-Path -LiteralPath $pg -PathType Leaf)) { throw 'HOLD: existing PG17 restore tool missing; do not install another version automatically.' }
$gpg = (Get-Command gpg.exe -CommandType Application -ErrorAction Stop).Source
$gpgconf = (Get-Command gpgconf.exe -CommandType Application -ErrorAction Stop).Source
$original = (Resolve-Path -LiteralPath $Source).Path
if ((Get-FileHash -LiteralPath $original -Algorithm SHA256).Hash -ne $expectedCipher) {
    throw 'HOLD: source is not the previously verified ciphertext; no files changed.'
}
$nonce = [guid]::NewGuid().ToString('N')
$work = Join-Path $env:LOCALAPPDATA ("BFit-Rewrap-Temporary-" + $nonce)
$dest = Join-Path $env:LOCALAPPDATA ("BFit-Recovery-Symmetric-" + $nonce)
$plain = Join-Path $work 'verified.dump'
$recovered = Join-Path $work 'recovered.dump'
$cipher = Join-Path $work 'database-aes256.gpg'
$sealHome = Join-Path $work 'seal-home'
$verifyHome = Join-Path $work 'verify-home'
function Assert-Exit([string]$Step,[int]$ExitCode) {
    if ($ExitCode -ne 0) { throw ("HOLD: " + $Step + " failed; preserve original archive and key.") }
}
$ok = $false
$cleanupFailed = $false
try {
    New-Item -ItemType Directory -Path $work,$sealHome,$verifyHome | Out-Null
    Write-Host '1/3: Recover the previously verified dump using the existing installed GPG key. If prompted, use the original key passphrase.'
    & $gpg --output $plain --decrypt $original
    Assert-Exit 'original archive decryption' $LASTEXITCODE
    if ((Get-FileHash -LiteralPath $plain -Algorithm SHA256).Hash -ne $expectedDump) { throw 'HOLD: original plaintext digest mismatch.' }
    & $pg --list $plain | Out-Null
    Assert-Exit 'PG17 archive inventory' $LASTEXITCODE
    Write-Host '2/3: Enter a NEW strong recovery passphrase at the GPG prompt. Store it separately from the archive, not in chat or this script.'
    & $gpg --homedir $sealHome --no-symkey-cache --cipher-algo AES256 --output $cipher --symmetric $plain
    Assert-Exit 'symmetric encryption' $LASTEXITCODE
    Write-Host '3/3: Enter the same NEW passphrase again, using a separate empty GPG home.'
    & $gpg --homedir $verifyHome --no-symkey-cache --output $recovered --decrypt $cipher
    Assert-Exit 'fresh-home symmetric recovery' $LASTEXITCODE
    if ((Get-FileHash -LiteralPath $recovered -Algorithm SHA256).Hash -ne $expectedDump) { throw 'HOLD: recovered plaintext digest mismatch.' }
    & $pg --list $recovered | Out-Null
    Assert-Exit 'recovered PG17 archive inventory' $LASTEXITCODE
    $newHash = (Get-FileHash -LiteralPath $cipher -Algorithm SHA256).Hash
    New-Item -ItemType Directory -Path $dest | Out-Null
    $final = Join-Path $dest 'database-aes256.gpg'
    Move-Item -LiteralPath $cipher -Destination $final -ErrorAction Stop
    if ((Get-FileHash -LiteralPath $final -Algorithm SHA256).Hash -ne $newHash) { throw 'HOLD: final ciphertext digest mismatch.' }
    $ok = $true
} finally {
    foreach ($tempGpgHome in @($sealHome,$verifyHome)) {
        if (Test-Path -LiteralPath $tempGpgHome -PathType Container) {
            try {
                & $gpgconf --homedir $tempGpgHome --kill all | Out-Null
                if ($LASTEXITCODE -ne 0) { $cleanupFailed = $true }
            } catch { $cleanupFailed = $true }
        }
    }
    if (Test-Path -LiteralPath $work -PathType Container) {
        try { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction Stop } catch { $cleanupFailed = $true }
    }
    if ($cleanupFailed -or (Test-Path -LiteralPath $work)) {
        Write-Warning 'HOLD: temporary workspace cleanup not confirmed. Keep the encrypted disk protected; inspect the exact temporary folder before further action.'
        Write-Host $work
    }
}
if ($ok -and -not $cleanupFailed -and -not (Test-Path -LiteralPath $work)) {
    Write-Host 'REWRAP_LOCAL_ROUNDTRIP_PASS'
    Write-Host ("Encrypted file: " + $final)
    Write-Host ("Ciphertext SHA256: " + $newHash)
    Write-Host 'Keep all original backup/key files. Independent remote-copy verification, separate passphrase custody and current deletion ledger are still required.'
} else {
    throw 'HOLD: no complete local rewrap qualification.'
}
