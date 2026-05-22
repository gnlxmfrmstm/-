# GitHub Pages로 링크 공유하기

GitHub Pages는 정적 웹사이트를 무료로 올려주는 기능입니다. 배포가 끝나면 아래 같은 링크 하나로 친구들이 접속할 수 있습니다.

```text
https://YOUR_GITHUB_ID.github.io/study-proof-club/
```

## 중요한 점

GitHub Pages는 화면을 올려주는 역할만 합니다. 친구들이 같은 인증 현황과 사진을 공유하려면 Supabase 데이터베이스 설정도 필요합니다.

`config.js`가 비어 있으면 사이트는 열리지만 데이터는 각자 브라우저에 따로 저장됩니다.

## 1. Supabase 설정

1. Supabase에서 새 프로젝트를 만듭니다.
2. SQL Editor를 열고 `supabase-schema.sql` 내용을 실행합니다.
3. Project Settings > API에서 Project URL과 anon public key를 확인합니다.
4. `config.js`를 아래처럼 채웁니다.

```js
window.STUDY_PROOF_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_ID.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_ANON_KEY",
  groupId: "my-study-group",
  photoBucket: "proof-photos",
};
```

`groupId`는 모임 이름입니다. 같은 `groupId`를 쓰는 사람들은 같은 데이터를 공유합니다.

## 2. GitHub 저장소 만들기

1. GitHub에서 새 repository를 만듭니다.
2. 이름은 예를 들어 `study-proof-club`으로 정합니다.
3. 아래 파일들을 모두 업로드합니다.

- `.nojekyll`
- `README.md`
- `index.html`
- `styles.css`
- `app.js`
- `config.js`
- `config.example.js`
- `supabase-schema.sql`
- `DEPLOY.md`

## 3. GitHub Pages 켜기

1. 저장소의 Settings로 들어갑니다.
2. Pages 메뉴를 엽니다.
3. Build and deployment에서 Source를 `Deploy from a branch`로 선택합니다.
4. Branch를 `main`, 폴더를 `/root`로 선택하고 Save를 누릅니다.
5. 잠시 기다리면 GitHub Pages 주소가 표시됩니다.

그 주소를 친구들에게 공유하면 됩니다.

## 참고

이 구성은 친구들끼리 쓰는 간단한 MVP용입니다. 링크를 아는 사람은 데이터를 수정할 수 있으므로, 외부 공개 사이트로 키우려면 로그인 기능과 권한 관리를 추가하는 편이 좋습니다.
