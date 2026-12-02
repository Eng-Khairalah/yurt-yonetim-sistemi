using System.Data;
using Dormitory.Api.Data;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Dormitory.Api.Api;

public static class ProcedureRunner
{
    public static async Task<int> ExecuteScalarIntAsync(DormitoryDbContext db, string procedureName,
        IEnumerable<SqlParameter> parameters, CancellationToken cancellationToken)
    {
        await db.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            await using var command = db.Database.GetDbConnection().CreateCommand();
            command.CommandType = CommandType.StoredProcedure;
            command.CommandText = procedureName;
            foreach (var parameter in parameters) command.Parameters.Add(parameter);
            var result = await command.ExecuteScalarAsync(cancellationToken);
            if (result is null or DBNull) throw new InvalidOperationException($"{procedureName} did not return its expected identifier.");
            return Convert.ToInt32(result);
        }
        finally
        {
            await db.Database.CloseConnectionAsync();
        }
    }

    public static async Task ExecuteAsync(DormitoryDbContext db, string procedureName,
        IEnumerable<SqlParameter> parameters, CancellationToken cancellationToken)
    {
        await db.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            await using var command = db.Database.GetDbConnection().CreateCommand();
            command.CommandType = CommandType.StoredProcedure;
            command.CommandText = procedureName;
            foreach (var parameter in parameters) command.Parameters.Add(parameter);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }
        finally
        {
            await db.Database.CloseConnectionAsync();
        }
    }
}
