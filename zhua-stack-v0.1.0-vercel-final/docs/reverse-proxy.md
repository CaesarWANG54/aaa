# 反向代理和 HTTPS 示例

生产环境不要让 Node 服务直接暴露到公网。建议让爪栈监听 `127.0.0.1:5177`，由 Caddy 或 Nginx 负责 HTTPS、请求体限制、超时和真实 IP。

## Caddy

```caddyfile
zhua.example.com {
  encode zstd gzip

  request_body {
    max_size 512MB
  }

  reverse_proxy 127.0.0.1:5177 {
    header_up X-Forwarded-For {remote_host}
    header_up X-Forwarded-Proto {scheme}
    transport http {
      read_timeout 30m
      write_timeout 30m
      dial_timeout 30s
    }
  }
}
```

## Nginx

```nginx
server {
  listen 80;
  server_name zhua.example.com;
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl http2;
  server_name zhua.example.com;

  ssl_certificate /etc/letsencrypt/live/zhua.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/zhua.example.com/privkey.pem;

  client_max_body_size 512m;
  proxy_read_timeout 1800s;
  proxy_send_timeout 1800s;
  proxy_request_buffering off;

  location / {
    proxy_pass http://127.0.0.1:5177;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

## Git HTTP 注意点

```text
/git/* 请求可能持续较久，不能使用过短超时
push 请求体可能很大，必须设置请求体上限
建议关闭请求缓冲，避免大 push 先写满代理临时目录
代理日志不要记录 Authorization header
```
