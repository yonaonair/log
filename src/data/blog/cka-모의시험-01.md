---
title: cka 모의시험 01
description: ''
pubDatetime: 2026-12-02T10:50:00.238Z
modDatetime: 2026-12-02T11:36:08.134Z
slug: cka-모의시험-01
featured: false
draft: false
tags: []
---
# Question: ArgoCD

> Install Argo CD in a kubernetes cluster using helm while ensuring the CRDs are not installed (as they are pre installed)
>
> 1. Add the official Argo CD Helm repository with the name argocd (<https://argoproj.github.io/argo-helm>)
>
> 2. Generate a Helm template using the release name argocd from the Argo CD chart version 7.7.3 for the argocd namespace
>
> 3. Ensure that CRDs are not installed by configuring the chart accordingly
>
> 4. Save the generated YAML manifest to /root/argo-helm.yaml
>
> Video link: <https://youtu.be/8GzJ-x9ffE0?si=7SCVm2JU7--Yrmte>

<div color="green" data-type="callout" data-color="green" class="callout callout-green">
<p>출제 범위: 클러스터 아키텍처, 설치 및 구성- Helm과 Kustomize 중 Helm</p><ul class="tight" data-tight="true"><li><p>Helm의 저장소, 차트, 릴리스 구조를 이해하고 있는가</p></li><li><p>설치하지 않고 결과 YAML만 뽑아낼 수 있는가 (<code>template</code>과 <code>install</code>의 차이)</p></li><li><p>차트의 설정값을 바꿔서 원하는 부분을 끌 수 있는가 (CRD 제외)</p></li></ul>
</div>

## 설명

### Helm이 필요한 이유

쿠버네티스는 **YAML로 원하는 상태를 적어서 제출하면 그 상태를 만들어 주는 시스템 →** `Yaml` = 매니페스트

간단한 웹서버 하나 = Deployment / Service 두개면 가능. but 실제로 쓰는 구성요소들이 훨씬 많음.

ArgoCD를 설치하면 만들어지는 것:

- Deployment/StatefulSet
  - argocd-server, argocd-repo-server, argocd-application-controller, argocd-redis 등
  - 실제로 도는 프로그램(Pod)들
- Service
  - argocd-server 등
  - 각 Pod에 접속할 주소
- ConfigMap / Secret
  - argocd-cm, argocd-secret 등
  - 설정값, 비밀번호
- ServiceAccount, Role, ClusterRole, RoleBinding
  - argocd-server 등
  - 각 프로그램이 쿠버네티스 API를 쓸 권한
- CRD
  - Application, ApplicationSet, AppProject
  - ArgoCD 전용 리소스 종류 정의

YAML이 수십 개, 수천 줄이 되기 때문에 사람이 직접 쓰고 버전마다 관리하기는 어려움.

→ 패키지 매니저가 필요한 이유. Helm은 쿠버네티스의 패키지 매니저.

### Helm의 구조

리눅스의 `apt`나 파이썬의 `pip`처럼 복잡한 소프트웨어를 명령어 몇 줄로 설치, 업그레이드, 삭제하게 해주는 도구

(1) 저장소: 차트들을 올려둔 웹 서버

→ 내려받기

(2) 차트: YAML 템플릿 묶음 + 기본 설정값 (설치 파일)

→ 값 채우기 = 렌더링

(3) 완성된 매니페스트: 실제 yaml

→ 클러스터에 적용

(4) 릴리즈: 이름이 붙은 설치본 (= 설치된 앱)

- 차트 Chart
  - 빈칸 뚫린 템플릿. 보통 차트 폴더 안의 구성

```
argo-cd/
├── Chart.yaml       # 차트 이름, 버전 정보
├── values.yaml      # 빈칸에 들어갈 기본값
└── templates/       # 빈칸이 뚫린 YAML 양식들
    ├── server-deployment.yaml
    ├── server-service.yaml
    └── ...
```

- 템플릿 안

```
metadata:
  name: {{ .Release.Name }}-server          # 릴리스 이름이 들어갈 자리
  namespace: {{ .Release.Namespace }}       # 네임스페이스가 들어갈 자리
spec:
  replicas: {{ .Values.server.replicas }}   # values.yaml의 값이 들어갈 자리
```

- 값: 차트 안 `values.yaml`에 기본값, 설치하는 사람이 `—set 키=값`이나 `-f 파일.yaml`로 우너하는 값만 덮어씀. 차트르르 고치지 않고 동작 수정 가능한 방법을 사용
- 렌더링: 값을 채워서 완성된 yaml을 만드는 과정.
- 릴리스: 차트를 클러스터에 실체로 설치한 설치본 하나를 이르는 말. 같은 차트를 한 클러스터에 여러 번 설치할 수 있어서 (개발용/운영용 등) 이름으로 구분함(=릴리스 이름). 릴리스 이름은 `{{ .Release.Name }}` 자리에 들어가서 리소스 이름의 일부가 됨. 릴리스 이름을 `argocd`로 지정하는 건 결과물의 리소스 이름을 `argocd-server`, `argocd-repo-server` 같은 형태로 맞추라는 뜻. <mark>릴리스 이름이 달라지면 채점에서 틀림.</mark>

### ArgoCD

- Git 저장소의 내용과 클러스터 상태를 계속 똑같이 맞춰주는 배포 도구
- ArgoCD 없이 배포하면 사람이 `kubectl apply`를 직접 실행 → 누가 언제 무엇을 바꿨는지 추적하기 어렵고 누가 클러스터를 손으로 바꿔도 알 수 X
- 흐름

(1) 개발자가 Git 저장소의 YAML을 수정하고 push\
(2) ArgoCD가 Git을 지켜보다가 변경을 감지\
(3) 클러스터를 Git 내용과 똑같이 맞춤 (Sync)\
(4) 누가 클러스터를 손으로 바꾸면 Git 기준으로 되돌림

- Git에 적힌 내용이 클러스터의 정답이 되는 방식이라 GitOps라고 부름
- 장점
  - 모든 변경이 Git 커밋으로 기록 → 이력 추적, 리뷰, 롤백 쉬움
  - 분류: CD(Continuous Delivery, 지속적 배포) 도구
- ArgoCD 자신도 쿠버네티스 위에서 Pod으로 도는 프로그램이라서 먼저 클러스터에 설치해야 함. → <mark>이 설치를 Helm으로 수행하는 게 이번 문제</mark>

### CRD: API를 확장하는 정의서

- 쿠버네티스는 원래 Pod, Deployment, Service 같은 정해진 리소스 종류만 알고 있음
- ArgoCD는 이 Git 저장소의 이 경로를 저 네임스페이스에 배포하라는 설정을 저장해야함. <mark>→ 이런 리소스 종류는 쿠버네티스에 기본으로 존재하지 않음.</mark>
- <mark>따라서 이런 리소스 종류는 CRD(Custom Resource Definition)으로 새 리소스 종류를 등록해야함</mark>

```
# CRD가 등록되면 이런 리소스를 만들 수 있게 됨
apiVersion: argoproj.io/v1alpha1
kind: Application          # 원래 쿠버네티스에 없던 종류
metadata:
  name: my-app
spec:
  source:
    repoURL: https://github.com/...   # 이 Git 저장소의
    path: manifests                   # 이 경로를
  destination:
    namespace: my-app                 # 이 네임스페이스에 배포해라
```

따라서 CRD = API를 확장하는 정의서라고 볼 수 있음. . 등록 후에는 kubectl get applications처럼 기본 리소스와 똑같이 다룰 수 있게 됨.

- 주의할 점
  - CRD는 특정 네임스페이스에 속하지 않고 클러스터 전체에 하나만 존재\
    → 이미 등록돼 있는데 또 설치하면 충돌하거나 기존 정의를 덮어쓸 수 있음
  - —&gt; 그래서 문제에서 이미 설치돼 있으니(pre installed) 빼라고 한 거임. 실무에서도 CRD는 따로 관리하고 앱 설치에서는 빼는 경우가 많음

## 풀이

### 1. Add the official Argo CD Helm repository with the name argocd (<https://argoproj.github.io/argo-helm>)

```
helm repo add argocd https://argoproj.github.io/argo-helm #레포 주소 암기 필요
```

### 2. Generate a Helm template using the release name argocd from the Argo CD chart version 7.7.3 for the argocd namespace

```
root@controlplane:~$ helm repo list
NAME    URL                                 
argo    https://argoproj.github.io/argo-helm
```

#### 차트 이름 검색하기: helm search repo argo

```
helm search repo argo

NAME                            CHART VERSION   APP VERSION     DESCRIPTION                                       
argo/argo                       1.0.0           v2.12.5         A Helm chart for Argo Workflows                   
argo/argo-cd                    10.20.4         v3.6.4          A Helm chart for Argo CD, a declarative, GitOps...
argo/argo-ci                    1.0.0           v1.0.0-alpha2   A Helm chart for Argo-CI                          
argo/argo-events                2.4.28          v1.9.11         A Helm chart for Argo Events, the event-driven ...
argo/argo-lite                  0.1.0                           Lighweight workflow engine for Kubernetes         
argo/argo-rollouts              2.43.12         v1.10.2         A Helm chart for Argo Rollouts                    
argo/argo-workflows             2.0.20          v4.1.7          A Helm chart for Argo Workflows                   
argo/argocd-applicationset      1.12.1          v0.4.1          A Helm chart for installing ArgoCD ApplicationSet 
argo/argocd-apps                2.0.10                          A Helm chart for managing additional Argo CD Ap...
argo/argocd-image-updater       1.5.0           v1.5.0          A Helm chart for Argo CD Image Updater, a tool ...
argo/argocd-notifications       1.8.1           v1.2.1          A Helm chart for ArgoCD notifications, an add-o...
```

### 3. Ensure that CRDs are not installed by configuring the chart accordingly

```
# 차트 안 CRD 템플릿의 구조 (개념)
{{- if .Values.crds.install }}
apiVersion: apiextensions.k8s.io/v1
kind: CustomResourceDefinition
...
{{- end }}
```

#### 값 이름 확인하기

```
helm show values argocd/argo-cd --version 7.7.3 | grep -A5 "^crds:"
```

`helm show values` 차트의 기본 설정값 전체를 보여주는 명령 (필수 암기1!)

→ `--skip-crds`**가 아닌 이유:** 이건 차트의 crds/ 폴더에 들어 있는 CRD만 건너뛰게 됨. CRD를 crds/ 폴더가 아니라 일반 templates/ 안에 두고 crds.install 값으로 켜고 끄는 구조. 문제의 configuring the chart(차트를 설정해서)라는 표현도 값을 바꾸라는 힌트

### 4. Save the generated YAML manifest to /root/argo-helm.yaml

```
helm template argocd argocd/argo-cd --version 7.7.3 --namespace argocd --set crds.install=false > /root/argo-helm.yaml
```

## 채점

```
cd ~/CKA-PREP/Question-1 && chmod +x validate.sh && ./validate.sh
```

> ### 복습 질문
>
> 1. 차트, 저장소, 릴리스는 각각 무엇이고 어떤 관계인가요?
> 2. 렌더링이란 무엇이고, helm template과 helm install은 무엇이 다른가요?
> 3. 릴리스 이름을 바꾸면 결과물에서 무엇이 달라지나요?
> 4. ArgoCD는 어떤 문제를 해결하는 도구인가요?
> 5. CRD는 왜 필요하고, 왜 이 문제에서는 빼야 하나요?
> 6. 이 차트에서 --skip-crds가 통하지 않는 이유는 무엇인가요?
> 7. 차트에서 바꿀 수 있는 설정값은 어떻게 찾나요?

### 
