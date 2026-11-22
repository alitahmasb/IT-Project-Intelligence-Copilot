using ITProjectIntelligence.Domain.Common;

namespace ITProjectIntelligence.Domain.Organizations;

/// <summary>
/// فارسی: نماینده یک واحد در ساختار سازمانی، مانند معاونت، اداره کل یا اداره.
/// English: Represents an organizational unit, such as a division, general department, or department.
/// </summary>
public class OrganizationUnit : Entity
{
    /// <summary>
    /// فارسی: کد یکتای واحد سازمانی در ساختار بانک.
    /// English: Unique organizational unit code within the bank structure.
    /// </summary>
    public string Code { get; private set; }

    /// <summary>
    /// فارسی: نام واحد سازمانی.
    /// English: Name of the organizational unit.
    /// </summary>
    public string Name { get; private set; }

    /// <summary>
    /// فارسی: توضیحات تکمیلی واحد سازمانی.
    /// English: Additional description of the organizational unit.
    /// </summary>
    public string? Description { get; private set; }

    /// <summary>
    /// فارسی: شناسه واحد والد؛ برای واحدهای ریشه مقدار آن تهی است.
    /// English: Parent organizational unit identifier; null for root units.
    /// </summary>
    public Guid? ParentUnitId { get; private set; }

    /// <summary>
    /// فارسی: وضعیت فعال یا غیرفعال بودن واحد سازمانی.
    /// English: Indicates whether the organizational unit is active.
    /// </summary>
    public bool IsActive { get; private set; }

    /// <summary>
    /// فارسی: سازنده مورد استفاده زیرساخت ذخیره‌سازی برای بازیابی موجودیت.
    /// English: Constructor used by the persistence infrastructure when materializing the entity.
    /// </summary>
    private OrganizationUnit()
    {
        Code = string.Empty;
        Name = string.Empty;
    }

    /// <summary>
    /// فارسی: یک واحد سازمانی جدید ایجاد می‌کند.
    /// English: Creates a new organizational unit.
    /// </summary>
    /// <param name="code">فارسی: کد واحد. English: Unit code.</param>
    /// <param name="name">فارسی: نام واحد. English: Unit name.</param>
    /// <param name="parentUnitId">فارسی: شناسه واحد والد. English: Parent unit identifier.</param>
    /// <param name="description">فارسی: توضیحات واحد. English: Unit description.</param>
    /// <exception cref="ArgumentException">فارسی: در صورت خالی بودن کد یا نام. English: If the code or name is empty.</exception>
    public OrganizationUnit(
        string code,
        string name,
        Guid? parentUnitId = null,
        string? description = null)
    {
        Code = NormalizeRequired(code, nameof(code));
        Name = NormalizeRequired(name, nameof(name));
        ParentUnitId = parentUnitId;
        Description = NormalizeOptional(description);
        IsActive = true;
    }

    /// <summary>
    /// فارسی: نام و توضیحات واحد سازمانی را اصلاح می‌کند.
    /// English: Updates the organizational unit name and description.
    /// </summary>
    /// <param name="name">فارسی: نام جدید. English: New name.</param>
    /// <param name="description">فارسی: توضیحات جدید. English: New description.</param>
    public void Update(string name, string? description)
    {
        Name = NormalizeRequired(name, nameof(name));
        Description = NormalizeOptional(description);
        MarkAsUpdated();
    }

    /// <summary>
    /// فارسی: واحد والد را تغییر می‌دهد و از ارجاع مستقیم به خود جلوگیری می‌کند.
    /// English: Changes the parent unit and prevents direct self-referencing.
    /// </summary>
    /// <param name="parentUnitId">فارسی: شناسه واحد والد جدید. English: New parent unit identifier.</param>
    /// <exception cref="ArgumentException">فارسی: اگر واحد به‌عنوان والد خودش تعیین شود. English: If the unit is assigned as its own parent.</exception>
    public void ChangeParent(Guid? parentUnitId)
    {
        if (parentUnitId == Id)
        {
            throw new ArgumentException(
                "An organizational unit cannot be its own parent.",
                nameof(parentUnitId));
        }

        ParentUnitId = parentUnitId;
        MarkAsUpdated();
    }

    /// <summary>
    /// فارسی: واحد سازمانی را غیرفعال می‌کند؛ سابقه آن حذف نمی‌شود.
    /// English: Deactivates the organizational unit without deleting its historical record.
    /// </summary>
    public void Deactivate()
    {
        if (!IsActive)
            return;

        IsActive = false;
        MarkAsUpdated();
    }

    /// <summary>
    /// فارسی: مقدار اجباری را اعتبارسنجی و ابتدا و انتهای آن را پاک‌سازی می‌کند.
    /// English: Validates a required value and trims leading and trailing whitespace.
    /// </summary>
    /// <param name="value">فارسی: مقدار ورودی. English: Input value.</param>
    /// <param name="parameterName">فارسی: نام پارامتر برای گزارش خطا. English: Parameter name used in exceptions.</param>
    /// <returns>فارسی: مقدار معتبر و پاک‌سازی‌شده. English: Validated and trimmed value.</returns>
    private static string NormalizeRequired(string value, string parameterName)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            throw new ArgumentException(
                "Value cannot be empty.",
                parameterName);
        }

        return value.Trim();
    }

    /// <summary>
    /// فارسی: مقدار اختیاری را پاک‌سازی می‌کند و مقدار خالی را به تهی تبدیل می‌کند.
    /// English: Normalizes an optional value and converts empty input to null.
    /// </summary>
    /// <param name="value">فارسی: مقدار ورودی. English: Input value.</param>
    /// <returns>فارسی: مقدار پاک‌سازی‌شده یا تهی. English: Normalized value or null.</returns>
    private static string? NormalizeOptional(string? value)
    {
        return string.IsNullOrWhiteSpace(value)
            ? null
            : value.Trim();
    }
}
