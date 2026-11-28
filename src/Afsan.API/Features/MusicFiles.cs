using Microsoft.Extensions.Options;

namespace Afsan.API.Features;

public sealed class MusicFiles(IWebHostEnvironment env, IOptions<AiOptions> options)
{
    private static readonly HashSet<string> AllowedExtensions =
        [".mp3", ".wav", ".ogg", ".m4a", ".webm"];

    public string Root { get; } = ResolveRoot(env.ContentRootPath, options.Value.StoragePath);

    public async Task<string> SaveAsync(Guid userId, Guid id, byte[] bytes, string extension, CancellationToken ct)
    {
        extension = extension.ToLowerInvariant();
        if (!AllowedExtensions.Contains(extension))
            throw new InvalidOperationException("Audio extension is not allowed.");
        var name = id.ToString("N") + extension;
        var path = PathFor(userId, name);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var temporary = path + ".tmp";
        try
        {
            await File.WriteAllBytesAsync(temporary, bytes, ct);
            File.Move(temporary, path, overwrite: true);
            return name;
        }
        catch
        {
            if (File.Exists(temporary)) File.Delete(temporary);
            throw;
        }
    }

    public void TryDelete(Guid userId, string storedFile)
    {
        try
        {
            var path = PathFor(userId, storedFile);
            if (File.Exists(path)) File.Delete(path);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException)
        {
        }
    }

    public string PathFor(Guid userId, string storedFile)
    {
        if (storedFile.Length is < 36 or > 40 || storedFile[32] != '.')
            throw new InvalidOperationException("Stored music name is invalid.");
        var extension = storedFile[32..].ToLowerInvariant();
        if (!AllowedExtensions.Contains(extension))
            throw new InvalidOperationException("Stored music name is invalid.");
        if (!Guid.TryParseExact(storedFile[..32], "N", out _))
            throw new InvalidOperationException("Stored music name is invalid.");
        var root = Path.GetFullPath(Root);
        var full = Path.GetFullPath(Path.Combine(root, userId.ToString("N"), storedFile));
        var prefix = root.EndsWith(Path.DirectorySeparatorChar) ? root : root + Path.DirectorySeparatorChar;
        if (!full.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Stored music path is invalid.");
        return full;
    }

    private static string ResolveRoot(string contentRoot, string configured)
    {
        if (string.IsNullOrWhiteSpace(configured))
            return Path.GetFullPath(Path.Combine(contentRoot, "App_Data", "music"));
        var path = Path.IsPathRooted(configured)
            ? Path.Combine(configured, "music")
            : Path.Combine(contentRoot, configured, "music");
        return Path.GetFullPath(path);
    }
}
