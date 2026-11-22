using ITProjectIntelligence.Domain.Common;

namespace ITProjectIntelligence.Domain.Organizations;

/// <summary>
/// فارسی: تعریف یک پست سازمانی و ارتباط آن با واحد سازمانی مربوطه.
/// English: Defines an organizational position and its relationship with the owning organizational unit.
/// </summary>
public class Position : Entity
{
    /// <summary>
    /// فارسی: کد شناسایی پست سازمانی.
    /// English: Identification code of the organizational position.
    /// </summary>
    public string Code { get; private set; }

    /// <summary>
    /// فارسی: عنوان پست سازمانی.
    /// English: Title of the organizational position.
    /// </summary>
    public string Title { get; private set; }

    /// <summary>
    /// فارسی: شناسه واحد سازمانی مالک این پست.
    /// English: Identifier of the organizational unit that owns this position.
    /// </summary>
    public Guid OrganizationUnitId { get; private set; }

    /// <summary>
    /// فارسی: وضعیت فعال یا غیرفعال بودن پست سازمانی.
    /// English: Indicates whether the organizational position is active.
    /// </summary>
    public bool IsActive { get; private set; }

    /// <summary>
    /// فارسی: سازنده مورد استفاده زیرساخت ذخیره‌سازی برای بازیابی موجودیت.
    /// English: Constructor used by the persistence infrastructure when materializing the entity.
    /// </summary>
    private Position()
    {
        Code = string.Empty;
        Title = string.Empty;
    }

    /// <summary>
    /// فارسی: یک پست سازمانی جدید ایجاد می‌کند.
    /// English: Creates a new organizational position.
    /// </summary>
    /// <param name="code">فارسی: کد پست. English: Position code.</param>
    /// <param name="title">فارسی: عنوان پست. English: Position title.</param>
    /// <param name="organizationUnitId">فارسی: شناسه واحد سازمانی مالک. English: Owning organizational unit identifier.</param>
    /// <exception cref="ArgumentException">فارسی: در صورت نامعتبر بودن کد، عنوان یا شناسه واحد. English: If the code, title, or organizational unit identifier is invalid.</exception>
    public Position(string code, string title, Guid organizationUnitId)
    {
        Code = NormalizeRequired(code, nameof(code));
        Title = NormalizeRequired(title, nameof(title));

        if (organizationUnitId == Guid.Empty)
        {
            throw new ArgumentException(
                "Organization unit is required.",
                nameof(organizationUnitId));
        }

        OrganizationUnitId = organizationUnitId;
        IsActive = true;
    }

    /// <summary>
    /// فارسی: عنوان پست سازمانی را تغییر می‌دهد.
    /// English: Changes the organizational position title.
    /// </summary>
    /// <param name="title">فارسی: عنوان جدید. English: New position title.</param>
    public void UpdateTitle(string title)
    {
        Title = NormalizeRequired(title, nameof(title));
        MarkAsUpdated();
    }

    /// <summary>
    /// فارسی: پست سازمانی را غیرفعال می‌کند، بدون حذف سوابق انتساب قبلی اشخاص.
    /// English: Deactivates the position without deleting historical person assignments.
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
}
