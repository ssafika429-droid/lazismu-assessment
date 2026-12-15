[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string] $OfficialDdlPath,

    [string] $CandidateDdlPath,

    [ValidateSet('Markdown', 'Json')]
    [string] $OutputFormat = 'Markdown'
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($CandidateDdlPath)) {
    $CandidateDdlPath = Join-Path $PSScriptRoot '..\database\sql\DDL_QUESTION_BANK_MYSQL84.sql'
}

foreach ($inputPath in @($OfficialDdlPath, $CandidateDdlPath)) {
    if (-not (Test-Path -LiteralPath $inputPath -PathType Leaf)) {
        throw "DDL input file not found: $inputPath"
    }
    if ([System.IO.Path]::GetExtension($inputPath) -ine '.sql') {
        throw "Only .sql DDL files are accepted: $inputPath"
    }
    if ([System.IO.Path]::GetFileName($inputPath) -match '(?i)^\.env(?:\.|$)|credential|password|secret|token') {
        throw 'Input filename indicates a credential/configuration file; refusing to read it.'
    }
}

$officialResolvedPath = [System.IO.Path]::GetFullPath((Resolve-Path -LiteralPath $OfficialDdlPath).Path)
$candidateResolvedPath = [System.IO.Path]::GetFullPath((Resolve-Path -LiteralPath $CandidateDdlPath).Path)
if ($officialResolvedPath -ieq $candidateResolvedPath) {
    throw 'Official and candidate DDL paths must be different files.'
}

$script:Findings = New-Object 'System.Collections.Generic.List[object]'

function Add-Finding {
    param(
        [Parameter(Mandatory = $true)][string] $Status,
        [Parameter(Mandatory = $true)][string] $Area,
        [Parameter(Mandatory = $true)][string] $Object,
        [Parameter(Mandatory = $true)][string] $Details
    )

    [void] $script:Findings.Add([pscustomobject]@{
        Status  = $Status
        Area    = $Area
        Object  = $Object
        Details = $Details
    })
}

function Remove-SqlComments {
    param([Parameter(Mandatory = $true)][string] $Sql)

    $builder = New-Object System.Text.StringBuilder
    $quote = [char] 0
    $index = 0

    while ($index -lt $Sql.Length) {
        $character = $Sql[$index]

        if ($quote -ne [char] 0) {
            [void] $builder.Append($character)

            if ($character -eq '\' -and $quote -ne '`' -and ($index + 1) -lt $Sql.Length) {
                $index++
                [void] $builder.Append($Sql[$index])
            }
            elseif ($character -eq $quote) {
                if (($index + 1) -lt $Sql.Length -and $Sql[$index + 1] -eq $quote) {
                    $index++
                    [void] $builder.Append($Sql[$index])
                }
                else {
                    $quote = [char] 0
                }
            }

            $index++
            continue
        }

        if ($character -eq "'" -or $character -eq '"' -or $character -eq '`') {
            $quote = $character
            [void] $builder.Append($character)
            $index++
            continue
        }

        if ($character -eq '#' -or (
            $character -eq '-' -and
            ($index + 1) -lt $Sql.Length -and
            $Sql[$index + 1] -eq '-' -and
            (($index + 2) -ge $Sql.Length -or [char]::IsWhiteSpace($Sql[$index + 2]))
        )) {
            while ($index -lt $Sql.Length -and $Sql[$index] -ne "`n") {
                $index++
            }
            if ($index -lt $Sql.Length) {
                [void] $builder.Append("`n")
                $index++
            }
            continue
        }

        if ($character -eq '/' -and ($index + 1) -lt $Sql.Length -and $Sql[$index + 1] -eq '*') {
            [void] $builder.Append(' ')
            $index += 2
            while (($index + 1) -lt $Sql.Length -and -not (
                $Sql[$index] -eq '*' -and $Sql[$index + 1] -eq '/'
            )) {
                if ($Sql[$index] -eq "`n") {
                    [void] $builder.Append("`n")
                }
                $index++
            }
            if (($index + 1) -lt $Sql.Length) {
                $index += 2
            }
            continue
        }

        [void] $builder.Append($character)
        $index++
    }

    return $builder.ToString()
}

function Split-SqlTopLevel {
    param(
        [Parameter(Mandatory = $true)][string] $Text,
        [Parameter(Mandatory = $true)][char] $Delimiter
    )

    $items = New-Object 'System.Collections.Generic.List[string]'
    $builder = New-Object System.Text.StringBuilder
    $quote = [char] 0
    $depth = 0
    $index = 0

    while ($index -lt $Text.Length) {
        $character = $Text[$index]

        if ($quote -ne [char] 0) {
            [void] $builder.Append($character)
            if ($character -eq '\' -and $quote -ne '`' -and ($index + 1) -lt $Text.Length) {
                $index++
                [void] $builder.Append($Text[$index])
            }
            elseif ($character -eq $quote) {
                if (($index + 1) -lt $Text.Length -and $Text[$index + 1] -eq $quote) {
                    $index++
                    [void] $builder.Append($Text[$index])
                }
                else {
                    $quote = [char] 0
                }
            }
            $index++
            continue
        }

        if ($character -eq "'" -or $character -eq '"' -or $character -eq '`') {
            $quote = $character
            [void] $builder.Append($character)
        }
        elseif ($character -eq '(') {
            $depth++
            [void] $builder.Append($character)
        }
        elseif ($character -eq ')') {
            $depth--
            [void] $builder.Append($character)
        }
        elseif ($character -eq $Delimiter -and $depth -eq 0) {
            [void] $items.Add($builder.ToString())
            [void] $builder.Clear()
        }
        else {
            [void] $builder.Append($character)
        }

        $index++
    }

    [void] $items.Add($builder.ToString())
    return , $items.ToArray()
}

function Find-SqlClosingParen {
    param(
        [Parameter(Mandatory = $true)][string] $Text,
        [Parameter(Mandatory = $true)][int] $OpenIndex
    )

    $quote = [char] 0
    $depth = 0
    $index = $OpenIndex

    while ($index -lt $Text.Length) {
        $character = $Text[$index]

        if ($quote -ne [char] 0) {
            if ($character -eq '\' -and $quote -ne '`' -and ($index + 1) -lt $Text.Length) {
                $index++
            }
            elseif ($character -eq $quote) {
                if (($index + 1) -lt $Text.Length -and $Text[$index + 1] -eq $quote) {
                    $index++
                }
                else {
                    $quote = [char] 0
                }
            }
        }
        elseif ($character -eq "'" -or $character -eq '"' -or $character -eq '`') {
            $quote = $character
        }
        elseif ($character -eq '(') {
            $depth++
        }
        elseif ($character -eq ')') {
            $depth--
            if ($depth -eq 0) {
                return $index
            }
        }

        $index++
    }

    return -1
}

function Normalize-SqlFragment {
    param([AllowEmptyString()][string] $Text)

    if ($null -eq $Text) {
        return ''
    }

    $builder = New-Object System.Text.StringBuilder
    $quote = [char] 0
    $spacePending = $false
    $index = 0

    while ($index -lt $Text.Length) {
        $character = $Text[$index]

        if ($quote -ne [char] 0) {
            if ($quote -eq '`') {
                if ($character -eq '`') {
                    if (($index + 1) -lt $Text.Length -and $Text[$index + 1] -eq '`') {
                        [void] $builder.Append('`')
                        $index++
                    }
                    else {
                        $quote = [char] 0
                    }
                }
                else {
                    [void] $builder.Append($character)
                }
            }
            elseif ($character -eq '\' -and ($index + 1) -lt $Text.Length) {
                [void] $builder.Append($character)
                $index++
                [void] $builder.Append($Text[$index])
            }
            elseif ($character -eq $quote) {
                [void] $builder.Append($character)
                if (($index + 1) -lt $Text.Length -and $Text[$index + 1] -eq $quote) {
                    $index++
                    [void] $builder.Append($Text[$index])
                }
                else {
                    $quote = [char] 0
                }
            }
            else {
                [void] $builder.Append($character)
            }
            $index++
            continue
        }

        if ($character -eq "'" -or $character -eq '"') {
            if ($spacePending -and $builder.Length -gt 0) {
                [void] $builder.Append(' ')
            }
            $spacePending = $false
            $quote = $character
            [void] $builder.Append($character)
        }
        elseif ($character -eq '`') {
            $quote = $character
        }
        elseif ([char]::IsWhiteSpace($character)) {
            $spacePending = $true
        }
        else {
            if ($spacePending -and $builder.Length -gt 0) {
                [void] $builder.Append(' ')
            }
            $spacePending = $false
            [void] $builder.Append($character)
        }

        $index++
    }

    return $builder.ToString().Trim()
}

function Unquote-SqlIdentifier {
    param([Parameter(Mandatory = $true)][string] $Identifier)

    $value = $Identifier.Trim()
    if ($value.StartsWith('`') -and $value.EndsWith('`') -and $value.Length -ge 2) {
        $value = $value.Substring(1, $value.Length - 2).Replace('``', '`')
    }
    return $value
}

function Get-LastIdentifier {
    param([Parameter(Mandatory = $true)][string] $Identifier)

    $parts = Split-SqlTopLevel -Text $Identifier -Delimiter '.'
    return Unquote-SqlIdentifier -Identifier $parts[$parts.Count - 1]
}

function Get-ColumnList {
    param([Parameter(Mandatory = $true)][string] $ListText)

    $parts = Split-SqlTopLevel -Text $ListText -Delimiter ','
    $columns = New-Object 'System.Collections.Generic.List[string]'
    foreach ($part in $parts) {
        $normalized = Normalize-SqlFragment -Text $part
        if ($normalized -match '^(?<column>`[^`]+`|[A-Za-z0-9_$]+)$') {
            [void] $columns.Add((Unquote-SqlIdentifier -Identifier $normalized))
        }
        else {
            [void] $columns.Add($normalized)
        }
    }
    return , $columns.ToArray()
}

function Get-ConstraintPrefix {
    param([Parameter(Mandatory = $true)][string] $Text)

    $match = [regex]::Match($Text, '^\s*CONSTRAINT\s+(?<name>`[^`]+`|[A-Za-z0-9_$]+)\s+', 'IgnoreCase')
    if ($match.Success) {
        return [pscustomobject]@{
            Name = Unquote-SqlIdentifier -Identifier $match.Groups['name'].Value
            Rest = $Text.Substring($match.Length).Trim()
        }
    }

    return [pscustomobject]@{ Name = ''; Rest = $Text.Trim() }
}

function Get-DefaultExpression {
    param([Parameter(Mandatory = $true)][string] $Text)

    $match = [regex]::Match($Text, '\bDEFAULT\b', 'IgnoreCase')
    if (-not $match.Success) {
        return '(none declared)'
    }

    $value = $Text.Substring($match.Index + $match.Length).TrimStart()
    $quote = [char] 0
    $depth = 0
    $index = 0

    while ($index -lt $value.Length) {
        $character = $value[$index]
        if ($quote -ne [char] 0) {
            if ($character -eq '\' -and $quote -ne '`' -and ($index + 1) -lt $value.Length) {
                $index++
            }
            elseif ($character -eq $quote) {
                if (($index + 1) -lt $value.Length -and $value[$index + 1] -eq $quote) {
                    $index++
                }
                else {
                    $quote = [char] 0
                }
            }
        }
        elseif ($character -eq "'" -or $character -eq '"' -or $character -eq '`') {
            $quote = $character
        }
        elseif ($character -eq '(') {
            $depth++
        }
        elseif ($character -eq ')') {
            $depth--
        }
        elseif ($depth -eq 0 -and [char]::IsWhiteSpace($character)) {
            $tail = $value.Substring($index)
            if ($tail -match '^\s+(?:NOT\s+NULL|NULL\b|AUTO_INCREMENT\b|ON\s+UPDATE\b|COMMENT\b|COLLATE\b|CHARACTER\s+SET\b|GENERATED\b|AS\b|VIRTUAL\b|STORED\b|INVISIBLE\b)') {
                return (Normalize-SqlFragment -Text $value.Substring(0, $index))
            }
        }
        $index++
    }

    return (Normalize-SqlFragment -Text $value)
}

function Parse-ColumnDefinition {
    param(
        [Parameter(Mandatory = $true)][string] $Definition,
        [Parameter(Mandatory = $true)] $Table
    )

    $match = [regex]::Match($Definition, '^\s*(?<name>`[^`]+`|[A-Za-z0-9_$]+)\s+(?<rest>.+)$', 'Singleline')
    if (-not $match.Success) {
        [void] $Table.ParseNotes.Add('Unrecognized table element; its text is omitted from the report.')
        return
    }

    $name = Unquote-SqlIdentifier -Identifier $match.Groups['name'].Value
    $rest = $match.Groups['rest'].Value.Trim()
    $typeMatch = [regex]::Match(
        $rest,
        '^(?<type>[A-Za-z]+(?:\s*\([^)]*\))?(?:\s+(?:UNSIGNED|ZEROFILL))*)',
        'IgnoreCase'
    )

    if (-not $typeMatch.Success) {
        [void] $Table.ParseNotes.Add("Could not parse type for column [$name].")
        return
    }

    $typeRaw = $typeMatch.Groups['type'].Value
    $unsigned = $typeRaw -match '\bUNSIGNED\b'
    $type = Normalize-SqlFragment -Text ($typeRaw -replace '\s+UNSIGNED\b', '' -replace '\s+ZEROFILL\b', '')
    $generatedMatch = [regex]::Match($rest, '(?is)(?:GENERATED\s+ALWAYS\s+)?AS\s*\(')
    $generatedExpression = '(none)'
    $generatedStorage = '(none)'
    if ($generatedMatch.Success) {
        $open = $generatedMatch.Index + $generatedMatch.Length - 1
        $close = Find-SqlClosingParen -Text $rest -OpenIndex $open
        if ($close -ge 0) {
            $generatedExpression = Normalize-SqlFragment -Text $rest.Substring($open + 1, $close - $open - 1)
            $tail = $rest.Substring($close + 1)
            $storageMatch = [regex]::Match($tail, '\b(VIRTUAL|STORED)\b', 'IgnoreCase')
            if ($storageMatch.Success) {
                $generatedStorage = $storageMatch.Groups[1].Value.ToUpperInvariant()
            }
            else {
                $generatedStorage = 'IMPLICIT'
            }
        }
        else {
            [void] $Table.ParseNotes.Add("Unclosed generated expression for column [$name].")
        }
    }

    if ($rest -match '\bNOT\s+NULL\b') {
        $nullable = 'NO'
    }
    elseif ($rest -match '\bNULL\b') {
        $nullable = 'YES'
    }
    else {
        $nullable = 'IMPLICIT YES'
    }

    $charsetMatch = [regex]::Match($rest, '\bCHARACTER\s+SET\s+(?<value>[A-Za-z0-9_]+)', 'IgnoreCase')
    $collationMatch = [regex]::Match($rest, '\bCOLLATE\s+(?<value>[A-Za-z0-9_]+)', 'IgnoreCase')
    $onUpdateMatch = [regex]::Match($rest, '\bON\s+UPDATE\s+(?<value>.+)$', 'IgnoreCase')
    $onUpdate = '(none declared)'
    if ($onUpdateMatch.Success) {
        $onUpdate = Normalize-SqlFragment -Text $onUpdateMatch.Groups['value'].Value
    }

    $column = [pscustomobject]@{
        Name               = $name
        Type               = $type.ToUpperInvariant()
        Unsigned           = [bool] $unsigned
        Nullable           = $nullable
        Default            = Get-DefaultExpression -Text $rest
        AutoIncrement      = [bool] ($rest -match '\bAUTO_INCREMENT\b')
        Generated          = $generatedExpression
        GeneratedStorage   = $generatedStorage
        CharacterSet       = if ($charsetMatch.Success) { $charsetMatch.Groups['value'].Value } else { '(none declared)' }
        Collation          = if ($collationMatch.Success) { $collationMatch.Groups['value'].Value } else { '(none declared)' }
        OnUpdate           = $onUpdate
        RawDefinition      = Normalize-SqlFragment -Text $Definition
    }

    $Table.Columns[$name] = $column

    if ($rest -match '\bPRIMARY\s+KEY\b') {
        [void] $Table.Keys.Add([pscustomobject]@{
            Kind = 'PRIMARY'
            Name = 'PRIMARY'
            Columns = @($name)
            Tail = ''
        })
    }
    if ($rest -match '\bUNIQUE\b') {
        [void] $Table.Keys.Add([pscustomobject]@{
            Kind = 'UNIQUE'
            Name = "<implicit:$name>"
            Columns = @($name)
            Tail = ''
        })
    }
}

function Parse-TableElement {
    param(
        [Parameter(Mandatory = $true)][string] $Definition,
        [Parameter(Mandatory = $true)] $Table
    )

    $prefix = Get-ConstraintPrefix -Text $Definition
    $constraintName = $prefix.Name
    $rest = $prefix.Rest
    if ([string]::IsNullOrWhiteSpace($rest)) {
        [void] $Table.ParseNotes.Add("Empty constraint: $($Definition.Trim())")
        return
    }

    if ($rest -match '^(?is)PRIMARY\s+KEY\s*\(') {
        $open = $rest.IndexOf('(')
        $close = Find-SqlClosingParen -Text $rest -OpenIndex $open
        if ($close -lt 0) {
            [void] $Table.ParseNotes.Add("Unclosed PRIMARY KEY definition.")
            return
        }
        $columns = Get-ColumnList -ListText $rest.Substring($open + 1, $close - $open - 1)
        [void] $Table.Keys.Add([pscustomobject]@{
            Kind = 'PRIMARY'
            Name = 'PRIMARY'
            Columns = $columns
            Tail = Normalize-SqlFragment -Text $rest.Substring($close + 1)
        })
        return
    }

    if ($rest -match '^(?is)FOREIGN\s+KEY\b') {
        $foreignMatch = [regex]::Match(
            $rest,
            '(?is)^FOREIGN\s+KEY(?:\s+(?<indexName>`[^`]+`|[A-Za-z0-9_$]+))?\s*\((?<local>[^()]*)\)\s+REFERENCES\s+(?<ref>(?:`[^`]+`|[A-Za-z0-9_$]+)(?:\s*\.\s*(?:`[^`]+`|[A-Za-z0-9_$]+))?)\s*\((?<remote>[^()]*)\)(?<tail>.*)$'
        )
        if (-not $foreignMatch.Success) {
            [void] $Table.ParseNotes.Add('Could not parse a FOREIGN KEY declaration; its text is omitted from the report.')
            return
        }

        $name = $constraintName
        if ([string]::IsNullOrWhiteSpace($name)) {
            $name = Unquote-SqlIdentifier -Identifier $foreignMatch.Groups['indexName'].Value
        }
        if ([string]::IsNullOrWhiteSpace($name)) {
            $name = '<unnamed>'
        }

        $tail = $foreignMatch.Groups['tail'].Value
        $deleteMatch = [regex]::Match($tail, '\bON\s+DELETE\s+(?<action>NO\s+ACTION|SET\s+NULL|SET\s+DEFAULT|CASCADE|RESTRICT)\b', 'IgnoreCase')
        $updateMatch = [regex]::Match($tail, '\bON\s+UPDATE\s+(?<action>NO\s+ACTION|SET\s+NULL|SET\s+DEFAULT|CASCADE|RESTRICT)\b', 'IgnoreCase')
        [void] $Table.ForeignKeys.Add([pscustomobject]@{
            Name = $name
            LocalColumns = (Get-ColumnList -ListText $foreignMatch.Groups['local'].Value)
            ReferencedTable = Get-LastIdentifier -Identifier $foreignMatch.Groups['ref'].Value
            ReferencedColumns = (Get-ColumnList -ListText $foreignMatch.Groups['remote'].Value)
            OnDelete = if ($deleteMatch.Success) { $deleteMatch.Groups['action'].Value.ToUpperInvariant() } else { '(not declared)' }
            OnUpdate = if ($updateMatch.Success) { $updateMatch.Groups['action'].Value.ToUpperInvariant() } else { '(not declared)' }
            Tail = Normalize-SqlFragment -Text $tail
        })
        return
    }

    if ($rest -match '^(?is)CHECK\s*\(') {
        $open = $rest.IndexOf('(')
        $close = Find-SqlClosingParen -Text $rest -OpenIndex $open
        if ($close -lt 0) {
            [void] $Table.ParseNotes.Add("Unclosed CHECK definition.")
            return
        }

        $checkName = $constraintName
        if ([string]::IsNullOrWhiteSpace($checkName)) {
            $checkName = '<unnamed>'
        }
        $tail = $rest.Substring($close + 1)
        $enforcement = 'OMITTED'
        if ($tail -match '\bNOT\s+ENFORCED\b') {
            $enforcement = 'NOT ENFORCED'
        }
        elseif ($tail -match '\bENFORCED\b') {
            $enforcement = 'ENFORCED'
        }
        [void] $Table.Checks.Add([pscustomobject]@{
            Name = $checkName
            Expression = Normalize-SqlFragment -Text $rest.Substring($open + 1, $close - $open - 1)
            EnforcementClause = $enforcement
        })
        return
    }

    if ($rest -match '^(?is)UNIQUE\b') {
        $uniqueMatch = [regex]::Match(
            $rest,
            '(?is)^UNIQUE(?:\s+(?:KEY|INDEX))?(?:\s+(?<name>`[^`]+`|[A-Za-z0-9_$]+))?\s*\('
        )
        if (-not $uniqueMatch.Success) {
            [void] $Table.ParseNotes.Add('Could not parse a UNIQUE key declaration; its text is omitted from the report.')
            return
        }
        $open = $uniqueMatch.Index + $uniqueMatch.Length - 1
        $close = Find-SqlClosingParen -Text $rest -OpenIndex $open
        if ($close -lt 0) {
            [void] $Table.ParseNotes.Add("Unclosed UNIQUE key definition.")
            return
        }
        $name = $constraintName
        if ([string]::IsNullOrWhiteSpace($name)) {
            $name = Unquote-SqlIdentifier -Identifier $uniqueMatch.Groups['name'].Value
        }
        if ([string]::IsNullOrWhiteSpace($name)) {
            $name = '<implicit>'
        }
        [void] $Table.Keys.Add([pscustomobject]@{
            Kind = 'UNIQUE'
            Name = $name
            Columns = (Get-ColumnList -ListText $rest.Substring($open + 1, $close - $open - 1))
            Tail = Normalize-SqlFragment -Text $rest.Substring($close + 1)
        })
        return
    }

    if ($rest -match '(?is)^(?:KEY|INDEX)\b') {
        $indexMatch = [regex]::Match(
            $rest,
            '(?is)^(?:KEY|INDEX)\s*(?<name>`[^`]+`|[A-Za-z0-9_$]+)?\s*\('
        )
        if (-not $indexMatch.Success) {
            [void] $Table.ParseNotes.Add('Could not parse an index declaration; its text is omitted from the report.')
            return
        }
        $open = $indexMatch.Index + $indexMatch.Length - 1
        $close = Find-SqlClosingParen -Text $rest -OpenIndex $open
        if ($close -lt 0) {
            [void] $Table.ParseNotes.Add("Unclosed index definition.")
            return
        }
        $name = Unquote-SqlIdentifier -Identifier $indexMatch.Groups['name'].Value
        if ([string]::IsNullOrWhiteSpace($name)) {
            $name = '<implicit>'
        }
        [void] $Table.Keys.Add([pscustomobject]@{
            Kind = 'INDEX'
            Name = $name
            Columns = (Get-ColumnList -ListText $rest.Substring($open + 1, $close - $open - 1))
            Tail = Normalize-SqlFragment -Text $rest.Substring($close + 1)
        })
        return
    }

    if ($rest -match '^(?is)(?:FULLTEXT|SPATIAL)\b') {
        [void] $Table.ParseNotes.Add('Unsupported FULLTEXT or SPATIAL index type; its text is omitted from the report.')
        return
    }

    if ($rest -match '^(?is)CHECK\b') {
        [void] $Table.ParseNotes.Add("Inline CHECK is not supported by this parser.")
        return
    }

    if (-not [string]::IsNullOrWhiteSpace($constraintName)) {
        [void] $Table.ParseNotes.Add('Unsupported named table constraint; its text is omitted from the report.')
        return
    }

    Parse-ColumnDefinition -Definition $rest -Table $Table
}

function Parse-TableOptions {
    param(
        [Parameter(Mandatory = $true)][AllowEmptyString()][string] $Options,
        [Parameter(Mandatory = $true)] $Table
    )

    $engineMatch = [regex]::Match($Options, '\bENGINE\s*=\s*(?<value>[A-Za-z0-9_]+)', 'IgnoreCase')
    $charsetMatch = [regex]::Match($Options, '\b(?:DEFAULT\s+)?(?:CHARACTER\s+SET|CHARSET)\s*=?\s*(?<value>[A-Za-z0-9_]+)', 'IgnoreCase')
    $collationMatch = [regex]::Match($Options, '\b(?:DEFAULT\s+)?COLLATE\s*=?\s*(?<value>[A-Za-z0-9_]+)', 'IgnoreCase')
    $Table.Engine = if ($engineMatch.Success) { $engineMatch.Groups['value'].Value } else { '(not declared)' }
    $Table.CharacterSet = if ($charsetMatch.Success) { $charsetMatch.Groups['value'].Value } else { '(not declared)' }
    $Table.Collation = if ($collationMatch.Success) { $collationMatch.Groups['value'].Value } else { '(not declared)' }
}

function Parse-DdlFile {
    param(
        [Parameter(Mandatory = $true)][string] $Path,
        [Parameter(Mandatory = $true)][string] $Label
    )

    $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
    $hasConditionalComments = $raw -match '/\*!'
    $sql = Remove-SqlComments -Sql $raw
    $tables = @{}
    $notes = New-Object 'System.Collections.Generic.List[string]'
    if ($hasConditionalComments) {
        [void] $notes.Add('MySQL versioned comments were found; their conditional SQL was not interpreted.')
    }

    $statements = Split-SqlTopLevel -Text $sql -Delimiter ';'
    foreach ($statement in $statements) {
        $trimmed = $statement.Trim()
        if ([string]::IsNullOrWhiteSpace($trimmed)) {
            continue
        }

        if ($trimmed -match '(?is)^\s*CREATE\s+TABLE\b') {
            $createMatch = [regex]::Match(
                $trimmed,
                '(?is)^\s*CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?<name>(?:`[^`]+`|[A-Za-z0-9_$]+)(?:\s*\.\s*(?:`[^`]+`|[A-Za-z0-9_$]+))?)\s*\('
            )
            if (-not $createMatch.Success) {
                [void] $notes.Add('Unsupported CREATE TABLE syntax; statement text is omitted from the report.')
                continue
            }

            $open = $createMatch.Index + $createMatch.Length - 1
            $close = Find-SqlClosingParen -Text $trimmed -OpenIndex $open
            if ($close -lt 0) {
                [void] $notes.Add("Could not find closing parenthesis for CREATE TABLE [$($createMatch.Groups['name'].Value)].")
                continue
            }

            $tableName = Get-LastIdentifier -Identifier $createMatch.Groups['name'].Value
            if ($tables.ContainsKey($tableName)) {
                [void] $notes.Add("Duplicate CREATE TABLE declaration for [$tableName].")
                continue
            }

            $table = [pscustomobject]@{
                Name = $tableName
                Columns = @{}
                Keys = New-Object 'System.Collections.Generic.List[object]'
                ForeignKeys = New-Object 'System.Collections.Generic.List[object]'
                Checks = New-Object 'System.Collections.Generic.List[object]'
                ParseNotes = New-Object 'System.Collections.Generic.List[string]'
                Engine = '(not declared)'
                CharacterSet = '(not declared)'
                Collation = '(not declared)'
            }

            $body = $trimmed.Substring($open + 1, $close - $open - 1)
            $elements = Split-SqlTopLevel -Text $body -Delimiter ','
            foreach ($element in $elements) {
                if (-not [string]::IsNullOrWhiteSpace($element)) {
                    Parse-TableElement -Definition $element.Trim() -Table $table
                }
            }
            Parse-TableOptions -Options $trimmed.Substring($close + 1) -Table $table
            $tables[$tableName] = $table
        }
        elseif ($trimmed -match '(?is)^\s*(?:INSERT|REPLACE|UPDATE|DELETE|TRUNCATE|DROP|CREATE\s+USER|GRANT|REVOKE)\b') {
            Add-Finding -Status 'FAIL' -Area 'Input scope' -Object $Label -Details 'Non-schema or destructive SQL statement found. The statement was not executed and its text is omitted from the report.'
        }
        elseif ($trimmed -match '(?is)^\s*(?:ALTER\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX)\b') {
            [void] $notes.Add('Separate ALTER TABLE/CREATE INDEX statements are not reconciled; statement text is omitted from the report.')
        }
        elseif ($trimmed -match '(?is)^\s*(?:SET|USE|LOCK\s+TABLES|UNLOCK\s+TABLES|START\s+TRANSACTION|COMMIT|CREATE\s+(?:VIEW|TRIGGER|DATABASE|SCHEMA|PROCEDURE|FUNCTION|EVENT))\b') {
            [void] $notes.Add('Non-table or session statement is not interpreted; statement text is omitted from the report.')
        }
        else {
            [void] $notes.Add('Unrecognized SQL statement is not interpreted; statement text is omitted from the report.')
        }
    }

    if ($tables.Count -eq 0) {
        [void] $notes.Add('No supported CREATE TABLE definitions were parsed.')
    }

    foreach ($note in $notes) {
        Add-Finding -Status 'NOT VERIFIED' -Area 'Parser coverage' -Object $Label -Details $note
    }
    foreach ($table in $tables.Values) {
        foreach ($note in $table.ParseNotes) {
            Add-Finding -Status 'NOT VERIFIED' -Area 'Parser coverage' -Object "$Label.$($table.Name)" -Details $note
        }
    }

    return [pscustomobject]@{
        Label = $Label
        Path = [System.IO.Path]::GetFullPath($Path)
        Tables = $tables
    }
}

function Get-KeySignature {
    param([Parameter(Mandatory = $true)] $Key)
    return "$($Key.Kind)|$($Key.Name)|$([string]::Join(',', [string[]] $Key.Columns))|$($Key.Tail)"
}

function Get-ForeignKeySignature {
    param([Parameter(Mandatory = $true)] $ForeignKey)
    return "$($ForeignKey.Name)|$($ForeignKey.ReferencedTable)|$([string]::Join(',', [string[]] $ForeignKey.LocalColumns))|$([string]::Join(',', [string[]] $ForeignKey.ReferencedColumns))|$($ForeignKey.OnDelete)|$($ForeignKey.OnUpdate)"
}

function Get-CheckSignature {
    param([Parameter(Mandatory = $true)] $Check)
    return "$($Check.Name)|$($Check.Expression)|$($Check.EnforcementClause)"
}

function Compare-CandidateNameInventory {
    param(
        [Parameter(Mandatory = $true)][string] $Area,
        [Parameter(Mandatory = $true)][string] $Object,
        [Parameter(Mandatory = $true)][AllowEmptyCollection()][string[]] $Expected,
        [Parameter(Mandatory = $true)][AllowEmptyCollection()][string[]] $Actual
    )

    $differences = @(Compare-Object -ReferenceObject @($Expected | Sort-Object) -DifferenceObject @($Actual | Sort-Object) -CaseSensitive)
    if ($differences.Count -eq 0) {
        Add-Finding -Status 'PASS' -Area $Area -Object $Object -Details 'Names match the migration-derived inventory.'
    }
    else {
        $formatted = @($differences | ForEach-Object { "$($_.SideIndicator)$($_.InputObject)" }) -join ', '
        Add-Finding -Status 'FAIL' -Area $Area -Object $Object -Details "Name differences (<= expected-only, => actual-only): $formatted"
    }
}

function Compare-NamedObjects {
    param(
        [Parameter(Mandatory = $true)][string] $Area,
        [Parameter(Mandatory = $true)][string] $TableName,
        [Parameter(Mandatory = $true)][AllowEmptyCollection()][object[]] $CandidateObjects,
        [Parameter(Mandatory = $true)][AllowEmptyCollection()][object[]] $OfficialObjects,
        [Parameter(Mandatory = $true)][scriptblock] $NameSelector,
        [Parameter(Mandatory = $true)][scriptblock] $SignatureSelector
    )

    $candidateMap = @{}
    foreach ($item in $CandidateObjects) {
        $name = & $NameSelector $item
        $candidateMap[$name] = $item
    }
    $officialMap = @{}
    foreach ($item in $OfficialObjects) {
        $name = & $NameSelector $item
        $officialMap[$name] = $item
    }

    foreach ($name in $candidateMap.Keys) {
        if (-not $officialMap.ContainsKey($name)) {
            Add-Finding -Status 'FAIL' -Area $Area -Object "$TableName.$name" -Details 'Present in candidate DDL but missing from the same-named table in official DDL.'
            continue
        }
        $candidateSignature = & $SignatureSelector $candidateMap[$name]
        $officialSignature = & $SignatureSelector $officialMap[$name]
        if ($candidateSignature -ceq $officialSignature) {
            Add-Finding -Status 'PASS' -Area $Area -Object "$TableName.$name" -Details 'Definition matches between the two DDL files.'
        }
        else {
            Add-Finding -Status 'FAIL' -Area $Area -Object "$TableName.$name" -Details "Definition differs. Candidate=[$candidateSignature]; Official=[$officialSignature]."
        }
    }

    foreach ($name in $officialMap.Keys) {
        if (-not $candidateMap.ContainsKey($name)) {
            Add-Finding -Status 'FAIL' -Area $Area -Object "$TableName.$name" -Details 'Present in official DDL but missing from candidate definition of the same-named table.'
        }
    }
}

function Compare-SharedTable {
    param(
        [Parameter(Mandatory = $true)] $CandidateTable,
        [Parameter(Mandatory = $true)] $OfficialTable
    )

    $tableName = $CandidateTable.Name
    $columnNames = @($CandidateTable.Columns.Keys + $OfficialTable.Columns.Keys | Sort-Object -Unique)
    foreach ($columnName in $columnNames) {
        $inCandidate = $CandidateTable.Columns.ContainsKey($columnName)
        $inOfficial = $OfficialTable.Columns.ContainsKey($columnName)
        if (-not $inCandidate -or -not $inOfficial) {
            $side = if ($inCandidate) { 'official' } else { 'candidate' }
            Add-Finding -Status 'FAIL' -Area 'Column' -Object "$tableName.$columnName" -Details "Column exists only in $side DDL."
            continue
        }

        $candidateColumn = $CandidateTable.Columns[$columnName]
        $officialColumn = $OfficialTable.Columns[$columnName]
        if ($candidateColumn.Name -cne $officialColumn.Name) {
            Add-Finding -Status 'NOT VERIFIED' -Area 'Identifier case' -Object "$tableName.$columnName" -Details "Candidate spelling=[$($candidateColumn.Name)]; official spelling=[$($officialColumn.Name)]."
        }
        foreach ($property in @(
            'Type', 'Unsigned', 'Nullable', 'Default', 'AutoIncrement',
            'Generated', 'GeneratedStorage', 'CharacterSet', 'Collation', 'OnUpdate',
            'RawDefinition'
        )) {
            $candidateValue = [string] $candidateColumn.$property
            $officialValue = [string] $officialColumn.$property
            if ($candidateValue -ceq $officialValue) {
                Add-Finding -Status 'PASS' -Area 'Column' -Object "$tableName.$columnName.$property" -Details "Matches: $candidateValue"
            }
            else {
                Add-Finding -Status 'FAIL' -Area 'Column' -Object "$tableName.$columnName.$property" -Details "Candidate=[$candidateValue]; Official=[$officialValue]."
            }
        }
    }

    if ($CandidateTable.Engine -ceq $OfficialTable.Engine) {
        Add-Finding -Status 'PASS' -Area 'Table option' -Object "$tableName.ENGINE" -Details "Matches: $($CandidateTable.Engine)"
    }
    else {
        Add-Finding -Status 'FAIL' -Area 'Table option' -Object "$tableName.ENGINE" -Details "Candidate=[$($CandidateTable.Engine)]; Official=[$($OfficialTable.Engine)]."
    }

    foreach ($property in @('CharacterSet', 'Collation')) {
        $candidateValue = [string] $CandidateTable.$property
        $officialValue = [string] $OfficialTable.$property
        if ($candidateValue -ceq $officialValue) {
            Add-Finding -Status 'PASS' -Area 'Table option' -Object "$tableName.$property" -Details "Declaration matches: $candidateValue"
        }
        else {
            Add-Finding -Status 'FAIL' -Area 'Table option' -Object "$tableName.$property" -Details "Candidate=[$candidateValue]; Official=[$officialValue]."
        }
    }

    Compare-NamedObjects -Area 'Key/index' -TableName $tableName `
        -CandidateObjects @($CandidateTable.Keys.ToArray()) `
        -OfficialObjects @($OfficialTable.Keys.ToArray()) `
        -NameSelector { param($item) "$($item.Kind)|$($item.Name)" } `
        -SignatureSelector { param($item) Get-KeySignature -Key $item }

    Compare-NamedObjects -Area 'Foreign key' -TableName $tableName `
        -CandidateObjects @($CandidateTable.ForeignKeys.ToArray()) `
        -OfficialObjects @($OfficialTable.ForeignKeys.ToArray()) `
        -NameSelector { param($item) $item.Name } `
        -SignatureSelector { param($item) Get-ForeignKeySignature -ForeignKey $item }

    Compare-NamedObjects -Area 'CHECK' -TableName $tableName `
        -CandidateObjects @($CandidateTable.Checks.ToArray()) `
        -OfficialObjects @($OfficialTable.Checks.ToArray()) `
        -NameSelector { param($item) $item.Name } `
        -SignatureSelector { param($item) Get-CheckSignature -Check $item }
}

function Test-ParentReferences {
    param(
        [Parameter(Mandatory = $true)] $Candidate,
        [Parameter(Mandatory = $true)] $Official
    )

    foreach ($candidateTable in $Candidate.Tables.Values) {
        foreach ($foreignKey in $candidateTable.ForeignKeys) {
            if ($Candidate.Tables.ContainsKey($foreignKey.ReferencedTable)) {
                $parent = $Candidate.Tables[$foreignKey.ReferencedTable]
                $parentSource = 'Question Bank candidate'
            }
            elseif ($Official.Tables.ContainsKey($foreignKey.ReferencedTable)) {
                $parent = $Official.Tables[$foreignKey.ReferencedTable]
                $parentSource = 'Official DDL'
            }
            else {
                Add-Finding -Status 'FAIL' -Area 'Parent reference' -Object "$($candidateTable.Name).$($foreignKey.Name)" -Details "Required parent table [$($foreignKey.ReferencedTable)] is absent from the official DDL file."
                continue
            }

            Add-Finding -Status 'WARNING' -Area 'FK declaration' -Object "$($candidateTable.Name).$($foreignKey.Name)" -Details "Parsed ($($foreignKey.LocalColumns -join ', ')) -> $($foreignKey.ReferencedTable)($($foreignKey.ReferencedColumns -join ', ')); ON DELETE=$($foreignKey.OnDelete); ON UPDATE=$($foreignKey.OnUpdate). Parent definition source: $parentSource. Effective server behavior is not verified."

            if ($foreignKey.LocalColumns.Count -ne $foreignKey.ReferencedColumns.Count) {
                Add-Finding -Status 'NOT VERIFIED' -Area 'Parent reference' -Object "$($candidateTable.Name).$($foreignKey.Name)" -Details 'Local and referenced FK column counts differ; parser cannot establish compatibility.'
                continue
            }

            for ($index = 0; $index -lt $foreignKey.LocalColumns.Count; $index++) {
                $localName = $foreignKey.LocalColumns[$index]
                $parentName = $foreignKey.ReferencedColumns[$index]
                if (-not $candidateTable.Columns.ContainsKey($localName)) {
                    Add-Finding -Status 'NOT VERIFIED' -Area 'Parent reference' -Object "$($candidateTable.Name).$($foreignKey.Name)" -Details "Could not resolve local column [$localName]."
                    continue
                }
                if (-not $parent.Columns.ContainsKey($parentName)) {
                    Add-Finding -Status 'FAIL' -Area 'Parent reference' -Object "$($candidateTable.Name).$($foreignKey.Name)" -Details "Parent column [$($foreignKey.ReferencedTable).$parentName] is absent from official DDL."
                    continue
                }

                $localColumn = $candidateTable.Columns[$localName]
                $parentColumn = $parent.Columns[$parentName]
                if ($localColumn.Type -ceq $parentColumn.Type -and $localColumn.Unsigned -eq $parentColumn.Unsigned) {
                    Add-Finding -Status 'PASS' -Area 'Parent type' -Object "$($candidateTable.Name).$localName -> $($foreignKey.ReferencedTable).$parentName" -Details "Compatible declared type: $($localColumn.Type) UNSIGNED=$($localColumn.Unsigned)."
                }
                else {
                    Add-Finding -Status 'FAIL' -Area 'Parent type' -Object "$($candidateTable.Name).$localName -> $($foreignKey.ReferencedTable).$parentName" -Details "Candidate FK column=[$($localColumn.Type), unsigned=$($localColumn.Unsigned)]; official parent=[$($parentColumn.Type), unsigned=$($parentColumn.Unsigned)]."
                }
            }

            $uniqueParentKey = $false
            $indexedParentKey = $false
            foreach ($key in $parent.Keys) {
                if ($key.Columns.Count -ne $foreignKey.ReferencedColumns.Count) {
                    continue
                }

                $sameOrderedColumns = $true
                for ($index = 0; $index -lt $key.Columns.Count; $index++) {
                    if ($key.Columns[$index] -ine $foreignKey.ReferencedColumns[$index]) {
                        $sameOrderedColumns = $false
                        break
                    }
                }
                if (-not $sameOrderedColumns) {
                    continue
                }

                if ($key.Kind -eq 'PRIMARY' -or $key.Kind -eq 'UNIQUE') {
                    $uniqueParentKey = $true
                }
                elseif ($key.Kind -eq 'INDEX') {
                    $indexedParentKey = $true
                }
            }

            $parentKeyName = "$($foreignKey.ReferencedTable).($($foreignKey.ReferencedColumns -join ', '))"
            if ($uniqueParentKey) {
                Add-Finding -Status 'PASS' -Area 'Parent key' -Object $parentKeyName -Details "An ordered PRIMARY or UNIQUE key is declared in the $parentSource definition."
            }
            elseif ($indexedParentKey) {
                Add-Finding -Status 'WARNING' -Area 'Parent key' -Object $parentKeyName -Details 'A matching ordered non-unique index is declared, but no matching PRIMARY/UNIQUE key was found. Confirm the referenced-key requirement with the project schema owner for the target MySQL version.'
            }
            else {
                Add-Finding -Status 'FAIL' -Area 'Parent key' -Object $parentKeyName -Details 'No matching ordered PRIMARY, UNIQUE, or ordinary index key was parsed for the referenced columns.'
            }
        }
    }
}

function Escape-MarkdownCell {
    param([AllowEmptyString()][string] $Text)
    return ($Text -replace '\|', '\|' -replace '\r?\n', ' ')
}

$official = Parse-DdlFile -Path $OfficialDdlPath -Label 'Official'
$candidate = Parse-DdlFile -Path $CandidateDdlPath -Label 'Question Bank candidate'

Add-Finding -Status 'PASS' -Area 'Parser' -Object 'Official DDL' -Details "Parsed $($official.Tables.Count) CREATE TABLE definitions from file."
Add-Finding -Status 'PASS' -Area 'Parser' -Object 'Question Bank candidate' -Details "Parsed $($candidate.Tables.Count) CREATE TABLE definitions from file."

$expectedTables = @(
    'questions',
    'question_versions',
    'question_bank_configurations',
    'question_bank_configuration_items',
    'assessment_question_snapshots',
    'assessment_answers'
)
$missingCandidateTables = @($expectedTables | Where-Object { -not $candidate.Tables.ContainsKey($_) })
$unexpectedCandidateTables = @($candidate.Tables.Keys | Where-Object { $_ -notin $expectedTables })
if ($missingCandidateTables.Count -eq 0 -and $unexpectedCandidateTables.Count -eq 0) {
    Add-Finding -Status 'PASS' -Area 'Candidate inventory' -Object 'Question Bank tables' -Details 'The six expected Question Bank table names were parsed.'
}
else {
    Add-Finding -Status 'FAIL' -Area 'Candidate inventory' -Object 'Question Bank tables' -Details "Missing=[$($missingCandidateTables -join ', ')]; unexpected=[$($unexpectedCandidateTables -join ', ')]."
}

$candidateForeignKeyCount = 0
$candidateCheckCount = 0
foreach ($table in $candidate.Tables.Values) {
    $candidateForeignKeyCount += $table.ForeignKeys.Count
    $candidateCheckCount += $table.Checks.Count
}
if ($candidateForeignKeyCount -eq 13) {
    Add-Finding -Status 'PASS' -Area 'Candidate inventory' -Object 'Foreign keys' -Details 'Parsed 13 foreign-key definitions.'
}
else {
    Add-Finding -Status 'FAIL' -Area 'Candidate inventory' -Object 'Foreign keys' -Details "Expected 13 definitions from the Question Bank migrations; parsed $candidateForeignKeyCount."
}
if ($candidateCheckCount -eq 9) {
    Add-Finding -Status 'PASS' -Area 'Candidate inventory' -Object 'CHECK constraints' -Details 'Parsed all nine named CHECK definitions.'
}
else {
    Add-Finding -Status 'FAIL' -Area 'Candidate inventory' -Object 'CHECK constraints' -Details "Expected nine definitions from the Question Bank migrations; parsed $candidateCheckCount."
}

$expectedCheckNames = @(
    'ck_qv_version', 'ck_qv_response_scale', 'ck_qbc_status',
    'ck_qbci_required', 'ck_qbci_order', 'ck_aqs_required',
    'ck_aqs_order', 'ck_aqs_snapshot_shape', 'ck_aa_shape'
)
$actualCheckNames = @($candidate.Tables.Values | ForEach-Object { $_.Checks } | ForEach-Object { $_.Name } | Sort-Object)
Compare-CandidateNameInventory -Area 'Candidate inventory' -Object 'CHECK names' -Expected $expectedCheckNames -Actual $actualCheckNames

$candidatePrimaryCount = 0
$candidateUniqueCount = 0
$candidateIndexCount = 0
foreach ($table in $candidate.Tables.Values) {
    foreach ($key in $table.Keys) {
        if ($key.Kind -eq 'PRIMARY') { $candidatePrimaryCount++ }
        elseif ($key.Kind -eq 'UNIQUE') { $candidateUniqueCount++ }
        elseif ($key.Kind -eq 'INDEX') { $candidateIndexCount++ }
    }
    foreach ($check in $table.Checks) {
        if ($check.EnforcementClause -eq 'NOT ENFORCED') {
            Add-Finding -Status 'FAIL' -Area 'CHECK enforcement clause' -Object "$($table.Name).$($check.Name)" -Details 'Candidate DDL explicitly declares this CHECK NOT ENFORCED.'
        }
    }
}
foreach ($expected in @(
    [pscustomobject]@{ Name = 'PRIMARY KEY'; Expected = 6; Actual = $candidatePrimaryCount },
    [pscustomobject]@{ Name = 'UNIQUE KEY'; Expected = 11; Actual = $candidateUniqueCount },
    [pscustomobject]@{ Name = 'ordinary INDEX'; Expected = 14; Actual = $candidateIndexCount }
)) {
    if ($expected.Actual -eq $expected.Expected) {
        Add-Finding -Status 'PASS' -Area 'Candidate inventory' -Object $expected.Name -Details "Parsed $($expected.Actual) declarations, matching the migration-derived count."
    }
    else {
        Add-Finding -Status 'FAIL' -Area 'Candidate inventory' -Object $expected.Name -Details "Expected $($expected.Expected) declarations from the migrations; parsed $($expected.Actual)."
    }
}

$primaryTableIssues = New-Object 'System.Collections.Generic.List[string]'
foreach ($tableName in $expectedTables) {
    if (-not $candidate.Tables.ContainsKey($tableName)) {
        [void] $primaryTableIssues.Add("$tableName is missing")
        continue
    }

    $primaryKeys = @($candidate.Tables[$tableName].Keys | Where-Object { $_.Kind -eq 'PRIMARY' })
    if ($primaryKeys.Count -ne 1 -or $primaryKeys[0].Columns.Count -ne 1 -or $primaryKeys[0].Columns[0] -ine 'id') {
        [void] $primaryTableIssues.Add("$tableName must declare PRIMARY KEY (id)")
    }
}
if ($primaryTableIssues.Count -eq 0) {
    Add-Finding -Status 'PASS' -Area 'Candidate inventory' -Object 'Primary-key columns' -Details 'Each expected table declares PRIMARY KEY (id).'
}
else {
    Add-Finding -Status 'FAIL' -Area 'Candidate inventory' -Object 'Primary-key columns' -Details ($primaryTableIssues -join '; ')
}

$expectedForeignKeyNames = @(
    'fk_q_created_by', 'fk_qv_question', 'fk_qv_created_by',
    'fk_qbc_type', 'fk_qbc_created_by', 'fk_qbci_configuration',
    'fk_qbci_version_question', 'fk_qbci_indicator', 'fk_aqs_assessment',
    'fk_aqs_item_config_version', 'fk_aqs_item_indicator',
    'fk_aqs_version_response', 'fk_aa_snapshot_response'
)
$actualForeignKeyNames = @($candidate.Tables.Values | ForEach-Object { $_.ForeignKeys } | ForEach-Object { $_.Name } | Sort-Object)
Compare-CandidateNameInventory -Area 'Candidate inventory' -Object 'Foreign-key names' -Expected $expectedForeignKeyNames -Actual $actualForeignKeyNames

$expectedUniqueNames = @(
    'uq_qv_question_ver', 'uq_qv_id_question', 'uq_qv_id_response',
    'uq_qbc_type_version', 'uq_qbc_published_type',
    'uq_qbci_config_question', 'uq_qbci_id_config_qv', 'uq_qbci_id_indicator',
    'uq_aqs_assessment_item', 'uq_aqs_id_response', 'uq_aa_snapshot'
)
$actualUniqueNames = @($candidate.Tables.Values | ForEach-Object { $_.Keys } | Where-Object { $_.Kind -eq 'UNIQUE' } | ForEach-Object { $_.Name } | Sort-Object)
Compare-CandidateNameInventory -Area 'Candidate inventory' -Object 'Unique-key names' -Expected $expectedUniqueNames -Actual $actualUniqueNames

$expectedIndexNames = @(
    'ix_q_created_by', 'ix_qv_question_created', 'ix_qv_created_by',
    'ix_qbc_type_status', 'ix_qbc_created_by', 'ix_qbci_config_order',
    'ix_qbci_qv_question', 'ix_qbci_indicator', 'ix_aqs_assessment_order',
    'ix_aqs_assessment_indicator', 'ix_aqs_item_config_version',
    'ix_aqs_item_indicator', 'ix_aqs_version_response', 'ix_aa_snapshot_response'
)
$actualIndexNames = @($candidate.Tables.Values | ForEach-Object { $_.Keys } | Where-Object { $_.Kind -eq 'INDEX' } | ForEach-Object { $_.Name } | Sort-Object)
Compare-CandidateNameInventory -Area 'Candidate inventory' -Object 'Index names' -Expected $expectedIndexNames -Actual $actualIndexNames

$overlap = @($candidate.Tables.Keys | Where-Object { $official.Tables.ContainsKey($_) })
if ($overlap.Count -eq 0) {
    Add-Finding -Status 'WARNING' -Area 'Table inventory' -Object 'Question Bank ownership' -Details 'No table names overlap between the official core DDL and the Question Bank candidate. This is expected for separately managed schemas; the six Question Bank definitions cannot be compared to core table definitions.'
}
else {
    foreach ($tableName in $overlap) {
        if ($candidate.Tables[$tableName].Name -cne $official.Tables[$tableName].Name) {
            Add-Finding -Status 'NOT VERIFIED' -Area 'Identifier case' -Object $tableName -Details "Candidate spelling=[$($candidate.Tables[$tableName].Name)]; official spelling=[$($official.Tables[$tableName].Name)]. Runtime equivalence depends on lower_case_table_names."
        }
        Compare-SharedTable -CandidateTable $candidate.Tables[$tableName] -OfficialTable $official.Tables[$tableName]
    }
}

$candidateOnly = @($candidate.Tables.Keys | Where-Object { -not $official.Tables.ContainsKey($_) })
foreach ($tableName in $candidateOnly) {
    Add-Finding -Status 'WARNING' -Area 'Table inventory' -Object $tableName -Details 'Candidate Question Bank table is not present in the approved core DDL file; this is expected when the core artifact contains only core tables.'
    Add-Finding -Status 'NOT VERIFIED' -Area 'Definition comparison' -Object $tableName -Details 'Columns, keys, indexes, foreign keys, CHECK expressions, and generated columns have no same-named official-table counterpart. This tool does not read the PHP migration sources.'
}

Test-ParentReferences -Candidate $candidate -Official $official

Add-Finding -Status 'NOT VERIFIED' -Area 'Server metadata' -Object 'Effective defaults and enforcement' -Details 'This offline parser cannot determine effective database/table charset or collation, SQL mode, actual CHECK enforcement, lower_case_table_names, server metadata, or current schema state.'
Add-Finding -Status 'NOT VERIFIED' -Area 'Server metadata' -Object 'assessment_period_id' -Details 'The Question Bank candidate does not define or verify the core assessment_periods relationship; obtain its approved project definition and resolve test-schema differences with the project schema owner.'
Add-Finding -Status 'NOT VERIFIED' -Area 'Foreign-key actions' -Object 'Implicit ON UPDATE behavior' -Details 'The candidate DDL declares ON DELETE RESTRICT and omits ON UPDATE clauses. Effective/default behavior is not verified against a MySQL server.'
Add-Finding -Status 'NOT VERIFIED' -Area 'CHECK enforcement' -Object 'Question Bank CHECKs' -Details 'The source DDL does not include explicit ENFORCED clauses on the nine CREATE TABLE checks. The correction migration verifies ENFORCED=YES for three checks, but this file-only tool cannot verify server enforcement.'
Add-Finding -Status 'NOT VERIFIED' -Area 'Migration parity' -Object 'Question Bank migrations' -Details 'The tool reads the candidate SQL file, not the seven PHP migration files; matching migration source requires a separate source review.'

$findingArray = @($script:Findings.ToArray() | Sort-Object Status, Area, Object)
$summary = [ordered]@{}
foreach ($status in @('PASS', 'FAIL', 'WARNING', 'NOT VERIFIED')) {
    $summary[$status] = @($findingArray | Where-Object { $_.Status -eq $status }).Count
}

$report = [pscustomobject]@{
    OfficialDdlPath = $official.Path
    CandidateDdlPath = $candidate.Path
    Summary = $summary
    Findings = $findingArray
}

if ($OutputFormat -eq 'Json') {
    $report | ConvertTo-Json -Depth 8
}
else {
    $builder = New-Object System.Text.StringBuilder
    [void] $builder.AppendLine('# MySQL DDL File Reconciliation')
    [void] $builder.AppendLine()
    [void] $builder.AppendLine('- Official DDL: `' + (Escape-MarkdownCell -Text $official.Path) + '`')
    [void] $builder.AppendLine('- Question Bank candidate: `' + (Escape-MarkdownCell -Text $candidate.Path) + '`')
    [void] $builder.AppendLine('- Database access / SQL execution: none')
    [void] $builder.AppendLine()
    [void] $builder.AppendLine('## Summary')
    foreach ($status in $summary.Keys) {
        [void] $builder.AppendLine("- **${status}:** $($summary[$status])")
    }
    [void] $builder.AppendLine()
    [void] $builder.AppendLine('## Findings')
    [void] $builder.AppendLine()
    [void] $builder.AppendLine('| Status | Area | Object | Details |')
    [void] $builder.AppendLine('|---|---|---|---|')
    foreach ($finding in $findingArray) {
        $statusCell = Escape-MarkdownCell -Text $finding.Status
        $areaCell = Escape-MarkdownCell -Text $finding.Area
        $objectCell = Escape-MarkdownCell -Text $finding.Object
        $detailsCell = Escape-MarkdownCell -Text $finding.Details
        [void] $builder.AppendLine("| $statusCell | $areaCell | $objectCell | $detailsCell |")
    }
    [void] $builder.AppendLine()
    [void] $builder.AppendLine('## Interpretation')
    [void] $builder.AppendLine()
    [void] $builder.AppendLine('PASS means the parser found the compared declarations equal in these files; it does not prove that either DDL was applied or that a live MySQL schema matches. FAIL identifies a parsed difference or a missing required parent. WARNING identifies expected separation or a condition needing owner confirmation. NOT VERIFIED identifies parser or server facts that this file-only comparison cannot establish.')
    Write-Output $builder.ToString()
}
