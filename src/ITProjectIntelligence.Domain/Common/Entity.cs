namespace ITProjectIntelligence.Domain.Common;

/// <summary>
/// فارسی: کلاس پایه موجودیت‌های دامنه که شناسه یکتا و زمان‌های ثبت و به‌روزرسانی را مدیریت می‌کند.
/// English: Base class for domain entities, managing unique identity and creation/update timestamps.
/// </summary>
public abstract class Entity
{
    /// <summary>
    /// فارسی: شناسه یکتای موجودیت.
    /// English: Unique identifier of the entity.
    /// </summary>
    public Guid Id { get; private set; }

    /// <summary>
    /// فارسی: زمان ایجاد موجودیت بر اساس ساعت هماهنگ جهانی (UTC).
    /// English: Entity creation timestamp in Coordinated Universal Time (UTC).
    /// </summary>
    public DateTime CreatedAtUtc { get; private set; }

    /// <summary>
    /// فارسی: زمان آخرین به‌روزرسانی موجودیت؛ در صورت عدم تغییر مقدار آن تهی است.
    /// English: Timestamp of the last entity update; null if the entity has not been updated.
    /// </summary>
    public DateTime? UpdatedAtUtc { get; private set; }

    /// <summary>
    /// فارسی: سازنده کلاس پایه؛ شناسه یکتا و زمان ایجاد را مقداردهی می‌کند.
    /// English: Initializes the base entity with a unique identifier and creation timestamp.
    /// </summary>
    protected Entity()
    {
        Id = Guid.NewGuid();
        CreatedAtUtc = DateTime.UtcNow;
    }

    /// <summary>
    /// فارسی: زمان آخرین تغییر موجودیت را به‌روزرسانی می‌کند.
    /// English: Updates the entity's last modification timestamp.
    /// </summary>
    protected void MarkAsUpdated()
    {
        UpdatedAtUtc = DateTime.UtcNow;
    }
}
