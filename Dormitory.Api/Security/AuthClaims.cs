using System.Security.Claims;
using Dormitory.Api.Models;

namespace Dormitory.Api.Security;

public static class AuthClaims
{
    public static int UserId(this ClaimsPrincipal principal) =>
        int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;

    public static ClaimsPrincipal PrincipalFor(AppUser user, IEnumerable<string> roles)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.UserID.ToString()),
            new(ClaimTypes.Name, user.UserName)
        };
        claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));
        return new ClaimsPrincipal(new ClaimsIdentity(claims, "YurtCookie", ClaimTypes.Name, ClaimTypes.Role));
    }
}
