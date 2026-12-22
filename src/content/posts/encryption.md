---
title: Encryption Example
published: 2020-02-02
description: 'Password: 123456'
encrypted: true
pinned: false
password: "123456"
tags: [Encryption]
category: Examples
---


# Password Protected Post

This is an example of a password-protected post in the Twilight theme. The content below is encrypted with AES-256-GCM using a key derived from the password with PBKDF2-HMAC-SHA-256, and can only be viewed by entering the correct password


## Frontmatter Example

```yaml
---
title: Encryption Example
published: 2020-02-02
encrypted: true
password: "your-password"
...
---
```

- `encrypted` - Whether encryption is enabled for the post.
- `password` - The password required to unlock the content.


## Note

:::warning
Do not use this for extremely sensitive information like bank passwords or private keys. Encryption happens in the browser and the encrypted payload is still part of the static output, so anyone can download it and try passwords offline. The password is only kept in the source frontmatter for build time; it is never rendered into the page, and `description`, excerpts and reading stats are hidden for encrypted posts. Use a strong, unique password — or real server-side access control for sensitive content.
:::