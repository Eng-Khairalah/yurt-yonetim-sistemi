using Dormitory.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using System.Data;

const string expectedDatabase = "YurtYonetimDB_Test";
const string connectionString = """Server=np:\\.\pipe\MSSQL$SQLEXPRESS\sql\query;Database=YurtYonetimDB_Test;Trusted_Connection=True;Encrypt=True;TrustServerCertificate=True;Connect Timeout=5;""";

if (Console.IsInputRedirected)
{
    Console.Error.WriteLine("Bu araç etkileşimli bir PowerShell penceresinde çalıştırılmalıdır.");
    return 2;
}

try
{
    await using var connection = new SqlConnection(connectionString);
    await connection.OpenAsync();

    await using (var databaseCheck = connection.CreateCommand())
    {
        databaseCheck.CommandText = "SELECT DB_NAME();";
        var connectedDatabase = (string?)await databaseCheck.ExecuteScalarAsync();
        if (!string.Equals(connectedDatabase, expectedDatabase, StringComparison.OrdinalIgnoreCase))
        {
            Console.Error.WriteLine($"Güvenlik kontrolü başarısız: yalnızca {expectedDatabase} kullanılabilir.");
            return 2;
        }
    }

    var accounts = new List<(int Id, string UserName, string Roles)>();
    await using (var list = connection.CreateCommand())
    {
        list.CommandText = """
            SELECT u.UserID, u.UserName,
                   STRING_AGG(r.RoleName, N', ') AS Roles
            FROM dbo.Users AS u
            JOIN dbo.UserRoles AS ur ON ur.UserID = u.UserID AND ur.EndedAt IS NULL
            JOIN dbo.AppRoles AS r ON r.AppRoleID = ur.AppRoleID
            WHERE u.IsActive = 1
            GROUP BY u.UserID, u.UserName
            ORDER BY u.UserName;
            """;

        await using var reader = await list.ExecuteReaderAsync();
        while (await reader.ReadAsync())
            accounts.Add((reader.GetInt32(0), reader.GetString(1), reader.GetString(2)));
    }

    if (accounts.Count == 0)
    {
        Console.WriteLine("Etkin demo hesabı bulunamadı.");
        return 1;
    }

    Console.WriteLine($"Veritabanı: {expectedDatabase} (Windows Authentication)");
    Console.WriteLine("Parolalar veya parola özetleri okunmaz ve gösterilmez.");
    for (var index = 0; index < accounts.Count; index++)
        Console.WriteLine($"{index + 1}. {accounts[index].UserName} — {accounts[index].Roles}");

    Console.Write("Parolasını yenilemek istediğiniz hesap numarası: ");
    if (!int.TryParse(Console.ReadLine(), out var selected) || selected < 1 || selected > accounts.Count)
    {
        Console.Error.WriteLine("Geçersiz hesap numarası.");
        return 1;
    }

    var password = ReadMasked("Yeni parola (en az 12 karakter): ");
    if (password.Length < 12)
    {
        Console.Error.WriteLine("Parola en az 12 karakter olmalıdır.");
        return 1;
    }

    var confirmation = ReadMasked("Yeni parola (tekrar): ");
    if (!string.Equals(password, confirmation, StringComparison.Ordinal))
    {
        Console.Error.WriteLine("Parolalar eşleşmiyor.");
        return 1;
    }

    var hasher = new PasswordHasher<AppUser>();
    var passwordHash = hasher.HashPassword(new AppUser { UserID = accounts[selected - 1].Id }, password);
    password = string.Empty;
    confirmation = string.Empty;

    await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync();
    await using (var update = connection.CreateCommand())
    {
        update.Transaction = transaction;
        update.CommandText = "UPDATE dbo.Users SET PasswordHash = @PasswordHash WHERE UserID = @UserID AND IsActive = 1;";
        update.Parameters.Add("@PasswordHash", SqlDbType.NVarChar, 4000).Value = passwordHash;
        update.Parameters.Add("@UserID", SqlDbType.Int).Value = accounts[selected - 1].Id;
        if (await update.ExecuteNonQueryAsync() != 1)
        {
            await transaction.RollbackAsync();
            Console.Error.WriteLine("Hesap güncellenemedi; veritabanı değişikliği geri alındı.");
            return 1;
        }
    }

    await transaction.CommitAsync();
    passwordHash = string.Empty;
    Console.WriteLine($"Demo hesabı parolası yenilendi: {accounts[selected - 1].UserName}");
    Console.WriteLine("Parola bu bilgisayarda saklanmadı. Şimdi Demo adresinde oturum açabilirsiniz.");
    return 0;
}
catch (Exception ex)
{
    Console.Error.WriteLine($"Demo hesabı işlemi tamamlanamadı: {ex.GetType().Name}: {ex.Message}");
    return 1;
}

static string ReadMasked(string prompt)
{
    Console.Write(prompt);
    var characters = new List<char>();
    while (true)
    {
        var key = Console.ReadKey(intercept: true);
        if (key.Key == ConsoleKey.Enter)
        {
            Console.WriteLine();
            return new string(characters.ToArray());
        }

        if (key.Key == ConsoleKey.Backspace)
        {
            if (characters.Count > 0)
                characters.RemoveAt(characters.Count - 1);
            continue;
        }

        if (!char.IsControl(key.KeyChar))
            characters.Add(key.KeyChar);
    }
}
