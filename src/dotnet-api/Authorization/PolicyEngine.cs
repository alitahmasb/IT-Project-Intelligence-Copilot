using ProjectIntelligence.Api.Contracts;

namespace ProjectIntelligence.Api.Authorization;

public sealed record UserPrincipal(
    string Uid,
    string Email,
    string Role,
    string Department,
    string Organization
);

/// <summary>
/// Enforces RBAC + ABAC policy checks (ADR-009) BEFORE retrieval or LLM calls:
/// Authorization First -> Retrieval Second -> LLM Third.
/// Fails closed if caller identity or resource metadata is missing.
/// </summary>
public interface IAuthorizationPolicyEngine
{
    bool CanAccessScope(
        UserPrincipal actor,
        AccessScope resourceScope,
        string resourceOwnerUid,
        string resourceDepartment,
        bool isProjectMember
    );
}

public sealed class AuthorizationPolicyEngine : IAuthorizationPolicyEngine
{
    public bool CanAccessScope(
        UserPrincipal actor,
        AccessScope resourceScope,
        string resourceOwnerUid,
        string resourceDepartment,
        bool isProjectMember)
    {
        if (string.IsNullOrWhiteSpace(actor.Uid))
            return false; // Fail closed

        return resourceScope switch
        {
            AccessScope.Personal => string.Equals(actor.Uid, resourceOwnerUid, StringComparison.Ordinal),
            AccessScope.Project => isProjectMember || string.Equals(actor.Uid, resourceOwnerUid, StringComparison.Ordinal) || actor.Role is "Executive" or "SystemAdmin",
            AccessScope.Department => string.Equals(actor.Department, resourceDepartment, StringComparison.OrdinalIgnoreCase) && actor.Role is "DepartmentManager" or "Executive" or "SystemAdmin",
            AccessScope.Organization => actor.Role is "Executive" or "SystemAdmin",
            AccessScope.System => actor.Role == "SystemAdmin",
            _ => false
        };
    }
}
