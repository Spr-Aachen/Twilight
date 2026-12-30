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
description: "Note this description is public metadata and can be seen on cards."
encrypted: true
password: "your-password"
...
---
```

- `description` - Public metadata. Even when the post is encrypted, it is shown on cards, meta tags, JSON-LD, OG images and the unlock screen, so it can hold a public summary or password hint. Do not put a real password here unless you intend to reveal it.
- `encrypted` - Whether encryption is enabled for the post.
- `password` - The password required to unlock the content.


## Note

:::warning
Do not use this for extremely sensitive information like bank passwords or private keys. Encryption happens in the browser and the encrypted payload is still part of the static output, so anyone can download it and try passwords offline. The password is only kept in the source frontmatter for build time and is never rendered into the page; excerpts, word count and reading time are hidden for encrypted posts. However, `description` is public metadata and stays visible for encrypted posts (cards, meta tags, JSON-LD, OG images and the unlock screen) — only put a password hint there if you intend to reveal it. Use a strong, unique password — or real server-side access control for sensitive content.
:::