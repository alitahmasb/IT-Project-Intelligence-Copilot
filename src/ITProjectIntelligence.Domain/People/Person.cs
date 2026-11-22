using ITProjectIntelligence.Domain.Common;

namespace ITProjectIntelligence.Domain.People;

/// <summary>
/// فارسی: اطلاعات هویتی و راه‌های ارتباطی یک شخص مرتبط با سازمان یا پروژه را نگهداری می‌کند.
/// English: Stores the identity and contact information of a person associated with the organization or a project.
/// </summary>
public class Person : Entity
{
    /// <summary>
    /// فارسی: نام شخص.
    /// English: Person's first name.
    /// </summary>
    public string FirstName { get; private set; }

    /// <summary>
    /// فارسی: نام خانوادگی شخص.
    /// English: Person's last name.
    /// </summary>
    public string LastName { get; private set; }

    /// <summary>
    /// فارسی: شماره پرسنلی شخص، در صورت وجود.
    /// English: Person's employee number, if available.
    /// </summary>
    public string? EmployeeNumber { get; private set; }

    /// <summary>
    /// فارسی: نشانی پست الکترونیکی شخص.
    /// English: Person's email address.
    /// </summary>
    public string? Email { get; private set; }

    /// <summary>
    /// فارسی: شماره تماس شخص.
    /// English: Person's contact phone number.
    /// </summary>
    public string? PhoneNumber { get; private set; }

    /// <summary>
    /// فارسی: وضعیت فعال یا غیرفعال بودن شخص در سامانه.
    /// English: Indicates whether the person is active in the system.
    /// </summary>
    public bool IsActive { get; private set; }

    /// <summary>
    /// فارسی: سازنده مورد استفاده زیرساخت ذخیره‌سازی برای بازیابی موجودیت.
    /// English: Constructor used by the persistence infrastructure when materializing the entity.
    /// </summary>
    private Person()
    {
        FirstName = string.Empty;
        LastName = string.Empty;
    }

    /// <summary>
    /// فارسی: یک شخص جدید با اطلاعات هویتی و ارتباطی اولیه ایجاد می‌کند.
    /// English: Creates a new person with initial identity and contact information.
    /// </summary>
    /// <param name="firstName">فارسی: نام شخص. English: Person's first name.</param>
    /// <param name="lastName">فارسی: نام خانوادگی شخص. English: Person's last name.</param>
    /// <param name="employeeNumber">فارسی: شماره پرسنلی اختیاری. English: Optional employee number.</param>
    /// <param name="email">فارسی: ایمیل اختیاری. English: Optional email address.</param>
    /// <param name="phoneNumber">فارسی: شماره تماس اختیاری. English: Optional phone number.</param>
    /// <exception cref="ArgumentException">فارسی: در صورت خالی بودن نام یا نام خانوادگی. English: If the first name or last name is empty.</exception>
    public Person(
        string firstName,
        string lastName,
        string? employeeNumber = null,
        string? email = null,
        string? phoneNumber = null)
    {
        FirstName = NormalizeRequired(firstName, nameof(firstName));
        LastName = NormalizeRequired(lastName, nameof(lastName));
        EmployeeNumber = NormalizeOptional(employeeNumber);
        Email = NormalizeOptional(email);
        PhoneNumber = NormalizeOptional(phoneNumber);
        IsActive = true;
    }

    /// <summary>
    /// فارسی: اطلاعات تماس شخص را به‌روزرسانی می‌کند.
    /// English: Updates the person's contact information.
    /// </summary>
    /// <param name="email">فارسی: نشانی ایمیل جدید یا تهی. English: New email address or null.</param>
    /// <param name="phoneNumber">فارسی: شماره تماس جدید یا تهی. English: New phone number or null.</param>
    public void UpdateContactInformation(string? email, string? phoneNumber)
    {
        Email = NormalizeOptional(email);
        PhoneNumber = NormalizeOptional(phoneNumber);
        MarkAsUpdated();
    }

    /// <summary>
    /// فارسی: شخص را غیرفعال می‌کند، بدون آنکه سوابق تاریخی او حذف شوند.
    /// English: Deactivates the person without deleting their historical records.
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
