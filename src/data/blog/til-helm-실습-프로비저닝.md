---
title: 'TIL: helm 실습 / 프로비저닝'
description: ''
pubDatetime: 2026-07-30T06:47:34.854Z
modDatetime: 2026-07-30T07:05:13.537Z
slug: til-helm-실습-프로비저닝
featured: false
draft: false
tags:
  - 쿠버네티스
  - helm
series: kubenetes
category: Tech
---
# 1. 복습

```yaml
문제) 아래 내용을 참고하여 workernode 1번에 로그를 남기는 Deployment를 배포하고 ConfigMap을 통해 해당 로그 파일을 workernode 2번에 백업 하시오.
(단, Helm으로 배포하고 Helm Cart 작성시 하나의 파일에 작성하시오.) *언급이 없는 속성 값(필드 값)은 default 또는 자유롭게 설정하여 작성

[Deployment] 246p 참고
 name: k8s-hostpath-volume
 namespace: cloud 
spec:
  nodeSelector:
    kubernetes.io/hostname: jinyung0101-worker1
hostPath:
      path: /var/log/k8s-logs
      type: DirectoryOrCreate

[CronJob]
  name: k8s-log-backup
  namespace: default
 schedule: "*/1 * * * *"
백업 위치: /var/log/k8s-logs-backup/날짜/
spec:
  nodeSelector:
    kubernetes.io/hostname: jinyung0101-worker1
```

## 0.0. 작업 설명

### 0.0.1. 목적

서버(노드)가 여러 대인 클러스터가 있고, 그중 하나가 worker1임. 하려는 건 딱 두 가지.

1. worker1이라는 서버의 디스크에 로그 파일을 계속 쌓는다 (Deployment가 하는 일)
2. 1분마다 "지금까지 쌓인 로그를, 오늘 날짜 이름의 폴더에 복사해서 보관해둔다" (CronJob이 하는 일)

⇒ 로그 쓰기 + 주기적으로 복사해서 안전하게 보관하기

```yaml
worker1 서버
├── /var/log/k8s-logs/          ← Deployment Pod이 계속 로그 씀 (여기서 nodeSelector: worker1 필요)
└── /var/log/k8s-logs-backup/날짜/  ← CronJob Pod이 1분마다 위 로그를 복사해옴 (얘도 nodeSelector: worker1 필요, 같은 디스크를 봐야 하니까)
```

즉 처음부터 끝까지 "worker1"이라는 한 서버 안에서, 폴더만 두 개(원본/백업) 나눠서 쓰는 작업

### 0.0.2. nodeSelector

클러스터엔 서버가 여러 대 있어서, 그냥 Pod을 만들면 쿠버네티스가 아무 서버에나 배치할 수 있음.. 근데 우리는 "로그를 worker1의 디스크에 쓴다"고 정했음. 그러니까 그 Pod이 실제로 worker1에서 돌아야 로그가 worker1 디스크에 쌓임. 다른 서버에서 돌면 엉뚱한 서버 디스크에 쌓여서 우리가 원하는 곳이 아니게 됨. `nodeSelector`는 그냥 "이 Pod은 반드시 worker1에서만 실행해"라는 못박기.

### 0.0.3. cronJob은 왜 worker1?

### 0.0.4. ConfigMap은 어디에 쓰이는 거임?

아직 얘기 안 했는데, 문제에 "ConfigMap을 통해 백업"이라고 했죠. 이건 위에서 얘기한 "복사하는 명령어(mkdir + cp + date)"를 Deployment/CronJob YAML 안에 직접 쓰는 대신, **그 스크립트를 ConfigMap에 담아두고**, CronJob이 그 ConfigMap을 파일처럼 불러와서 실행하는 방식이에요. 즉 ConfigMap = "백업 스크립트 보관함"이라고 생각하면 돼요.

## 0.1. 내가 한 풀이

### 0.1.1. Chart.yaml

- 기본 예시

```yaml
apiVersion: v1
name: multi-container
description: A Helm chart for Kubernetes
type: application
version: 0.1.0
appVersion: "0.1.0"
```

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<code>type</code> 에 대해서 <code>해당 차트가 배포 가능한 독립적인 애플리케이션인지, 아니면 다른 차트에서 재사용하기 위한 라이브러리인지 식별하는 메타데이터</code> 라고 설명이 되어 있는데, 이거 그대로 둬도 되는 건지?</p><p>→ <code>type: application</code> 자체는 그대로 둬도 괜찮아요 (배포 가능한 일반 차트라는 뜻이고, 이 문제처럼 Deployment/CronJob 배포할 때 쓰는 게 맞는 값). "library" 타입은 다른 차트에서 재사용하는 템플릿 모음일 때 쓰는 거라 여기엔 해당 안 돼요.</p>
</div>

#### \[ 체크 \] helm 버전

```yaml
ubuntu@jiseul494-master:~/20260728/review$ helm version

version.BuildInfo{Version:"v3.18.4", GitCommit:"d80839cf37d860c8aa9a0503fe463278f26cd5e2", GitTreeState:"clean", GoVersion:"go1.24.4"}
```

`apiVersion`이 지금 `v1`로 되어 있는데, `type` 필드는 Helm 2 (apiVersion v1) 차트에는 애초에 존재하지 않는 필드. `type`, `dependencies` 형식 등은 Helm 3부터 (apiVersion v2) 지원되는 스펙

#### 수정한 Chart.yaml

```yaml
apiVersion: v2 # Helm3 차트의 Chart.yaml에서 쓰는 apiVersion 값은 V2 
name: multi-container
description: A Helm chart for Kubernetes
type: application
version: 0.1.0
appVersion: "0.1.0"
```

- Helm 버전 자체는 v3.18.4지만, Chart.yaml 스펙 버전 표기는 v1/v2 두 가지뿐이고 Helm 3가 지원하는 건 v2

### 0.1.2. hostPath deployment

```yaml
apiVersion: v1
kind: Pod
metadata:
 name: k8s-hostpath-volume
 namespace: default
Spec:
 containers:
 - name: k8s-log-writer
 image: busybox
 command: [“sh”, “-c”]
 args:
 - while true; do
 echo “$(date)” >> /var/log/k8s.log;
 sleep 10;
 done
 volumeMounts:
 - name: k8s-log-volume
 mountPath: /var/log
 volumes:
 - name: k8s-log-volume
 hostPath:
 path: /var/log/k8s-logs
 type: DirectoryOrCreate
```

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓주어진 예시와 값이 다른데, 어떤 게 필수값인지 몰라서 어떻게 작성해야 할 지 몰르겠음!!</p><p>→ 주어진 예시는 <code>kind: Pod</code>인데, 문제에서 요구하는 건 <code>kind: Deployment</code>예요. Pod와 Deployment는 spec 구조 자체가 달라요.</p><p>Pod는 <code>spec:</code> 바로 밑에 <code>containers</code>, <code>volumes</code>가 옵니다. 근데 Deployment는 <code>spec:</code> 밑에 바로 containers가 오는 게 아니라, 그 사이에 뭔가 하나 더 껴야 해요. Deployment의 spec에 필수로 들어가는 게 뭔지 기억나세요?</p><p>힌트: Deployment는 여러 개의 Pod를 관리하기 때문에, "어떤 Pod들을 관리할지" 표시하는 필드(<code>selector</code>)와, 실제로 생성할 Pod의 틀(<code>template</code>)이 필요해요.</p><p>질문 3개 드릴게요:</p><ol><li><p>Deployment의 <code>apiVersion</code>은 뭐가 되어야 할까요? (Pod는 <code>v1</code>이었죠)</p></li><li><p><code>spec.selector.matchLabels</code>와 <code>spec.template.metadata.labels</code>는 왜 서로 값이 같아야 할까요?</p><ol class="tight" data-tight="true"><li><p>Deployment는 Pod를 직접 만드는 게 아니라 ReplicaSet을 통해 "어떤 라벨을 가진 Pod들을 내가 관리할지"를 지정해야 해요. 그 지정 필드가 <code>spec.selector.matchLabels</code>고, 실제로 생성되는 Pod에는 <code>spec.template.metadata.labels</code>로 그 라벨을 붙여줘야 해요.</p><p>공식 문서(Deployments, <a target="_blank" rel="noopener noreferrer nofollow" href="http://kubernetes.io/docs/concepts/workloads/controllers/deployment/#selector">kubernetes.io/docs/concepts/workloads/controllers/deployment/#selector</a>)에 이렇게 나와 있어요: <code>.spec.selector.matchLabels</code> 필드는 <code>.spec.template.metadata.labels</code> 필드와 반드시 일치해야 하고, 안 그러면 API에서 거부된다고요. 즉 이건 "권장"이 아니라 필수 규칙이에요.</p></li></ol></li><li><p>문제에서 준 <code>nodeSelector</code>, <code>hostPath</code> 값은 Deployment의 <code>spec</code> 바로 밑에 들어가야 할까요, 아니면 <code>spec.template.spec</code> 밑에 들어가야 할까요?</p><ol class="tight" data-tight="true"><li><p><code>nodeSelector</code>는 Deployment의 필드가 아니라 <strong>Pod의 필드</strong>예요 (공식문서: <a target="_blank" rel="noopener noreferrer nofollow" href="http://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/#nodeselector">kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/#nodeselector</a>). Deployment 안에서 Pod 스펙이 정의되는 곳이 <code>spec.template.spec</code>이니, 여기 들어가야 해요.</p></li><li><p><code>hostPath</code>도 마찬가지예요. 이건 그 자체로 최상위 필드가 아니라, <code>volumes</code> 리스트 안의 항목 하나가 갖는 속성이에요. <code>volumes</code>도 Pod 스펙 필드라서 역시 <code>spec.template.spec.volumes</code> 밑에 들어가고, 각 volume은 <code>name</code>이 있어야 컨테이너의 <code>volumeMounts</code>에서 참조할 수 있어요.</p></li></ol></li></ol>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓그럼 hostPath 템플릿이 아니라 deployment 템플릿 참조임?</p><p>→ 응 맞아요. 예시로 준 건 Pod 스펙이니까, 그 안의 <code>containers</code>(busybox 로그 작성 부분)와 <code>volumes</code>(hostPath) 내용은 그대로 재사용하되, 뼈대는 Deployment 표준 템플릿(<code>selector</code>, <code>template.metadata.labels</code>, <code>template.spec</code>)을 가져와서 그 안에 끼워 넣는 방식이에요.</p><p>즉 작업 순서는:</p><ol class="tight" data-tight="true"><li><p>Deployment 기본 골격 작성 (apiVersion: apps/v1, kind: Deployment, selector, template.metadata.labels)</p></li><li><p><code>template.spec</code> 안에 문제에서 준 <code>nodeSelector</code> 넣기</p></li><li><p><code>template.spec.containers</code>에 예시의 busybox 컨테이너(command/args/volumeMounts) 넣기</p></li><li><p><code>template.spec.volumes</code>에 문제에서 준 <code>hostPath</code> 내용을 name과 함께 넣기 (name은 컨테이너의 volumeMounts와 일치해야 함)</p></li></ol>
</div>

→ `yaml` 파일만 30분 붙들고 있어서 일단 클로드가 작성함 ㄱ-

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: k8s-hostpath-volume
  namespace: cloud
  labels:
    app: hostpath-deploy
spec:
  replicas: 1
  selector:
    matchLabels:
      app: hostpath-deploy
  template:
    metadata:
      labels:
        app: hostpath-deploy
    spec:
      nodeSelector:
        kubernetes.io/hostname: anhyunji494-worker1
      containers:
        - name: k8s-log-writer
          image: busybox
          command: ["sh", "-c"]
          args:
            - while true; do echo "$(date)" >> /var/log/k8s-logs/k8s.log; sleep 10; done
          volumeMounts:
            - name: k8s-log-volume
              mountPath: /var/log/k8s-logs
      volumes:
        - name: k8s-log-volume
          hostPath:
            path: /var/log/k8s-logs
            type: DirectoryOrCreate
```

<div color="green" data-type="callout" data-color="green" class="callout callout-green">
<p><br>💡<code>yaml</code> 파일 확인 팁</p><ul class="tight" data-tight="true"><li><p><code>kubectl explain deployment.spec.template.spec</code> 같은 명령어로 실제 필드 구조를 직접 조회하는 습관을 들이세요. 외우는 것보다 훨씬 정확해요.</p></li><li><p>작성 후 바로 <code>kubectl apply --dry-run=client -f 파일명.yaml</code>로 문법 검증하세요. 적용 전에 에러를 미리 잡아줘요.</p></li><li><p>한글/워드에서 복사하지 말고 터미널 에디터(vim, nano)나 VSCode에 직접 타이핑하세요. 스마트따옴표 문제가 여기서 계속 나왔어요.</p></li></ul>
</div>

### 0.1.3. cronjob

```yaml
ubuntu@jiseul494-master:~/20260728/review/templates$ k create cronjob k8s-log-backup --image=busybox  -n default --schedule='*/1 * * * *' --
dry-run="client" -o yaml > cronjob.yaml
```

- 초기 cronjob.yaml

```yaml
apiVersion: batch/v1
kind: CronJob
metadata:
  creationTimestamp: null
  name: k8s-log-backup
  namespace: default
spec:
  jobTemplate:
    metadata:
      creationTimestamp: null
      name: k8s-log-backup
    spec:
      template:
        metadata:
          creationTimestamp: null
        spec:
          containers:
          - image: busybox
            name: k8s-log-backup
            resources: {}
          restartPolicy: OnFailure
  schedule: '*/1 * * * *'
status: {}
```

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<code>ubuntu@jiseul494-master:~/20260728/review/templates$ k explain cronjob.spec.jobTemplate.spec</code> 의 결과를 해석 못하겠음</p><p>CronJob은 이렇게 4단계로 겹쳐 있어요:</p><pre><code>CronJob
└─ spec (CronJobSpec)
   └─ jobTemplate (JobTemplateSpec)
      └─ spec (JobSpec)         ← 방금 보신 게 이거예요
         └─ template (PodTemplateSpec)  ← 여기 밑에 또 spec이 있음!
            └─ spec (PodSpec)   ← nodeSelector, containers, volumes 여기!</code></pre><p>즉 Deployment에서 <code>spec.template.spec</code>이 Pod 스펙이었던 것처럼, CronJob은 한 단계 더 있어서 <code>spec.jobTemplate.spec.template.spec</code>이 Pod 스펙이에요. 방금 보신 출력에도 <code>template &lt;PodTemplateSpec&gt; -required-</code>라고 나와 있죠? 그게 다음 단계로 들어가는 문이에요.</p><p>이렇게 확인해보세요:</p><pre><code>kubectl explain cronjob.spec.jobTemplate.spec.template.spec</code></pre>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p><br>❓<strong>백업 위치는 어디에 넣어야 하지?</strong></p><p>백업 위치(<code>/var/log/k8s-logs-backup/날짜/</code>)는 조금 더 생각해볼 부분이 있어요. 몇 가지 질문 드릴게요:</p><ol class="tight" data-tight="true"><li><p>이 CronJob 컨테이너가 로그를 백업하려면 원본 로그(<code>/var/log/k8s-logs</code>)를 읽을 수 있어야 하고, 백업 위치에 쓸 수도 있어야 해요. 이걸 위해 volumes/volumeMounts가 몇 개 필요할까요?</p></li></ol><ul class="tight" data-tight="true"><li><p>CronJob 컨테이너가 할 일: ① 원본 로그 읽기, ② 백업 경로에 쓰기. 이 둘은 서로 다른 호스트 경로(<code>/var/log/k8s-logs</code> vs <code>/var/log/k8s-logs-backup</code>)니까, hostPath volume도 <strong>2개</strong> 필요해요. 각각 다른 <code>mountPath</code>로 컨테이너 안에 마운트하고요.</p></li></ul><ol class="tight" data-tight="true"><li><p>"날짜" 폴더를 매번 자동으로 만들려면 컨테이너 안에서 어떤 명령어로 오늘 날짜를 얻어야 할까요? (busybox에도 있는 명령어예요)</p></li></ol><ul class="tight" data-tight="true"><li><p>busybox 안에서 <code>date +%Y-%m-%d</code> 같은 명령어로 오늘 날짜 문자열을 뽑을 수 있어요. 그걸로 <code>mkdir -p /백업마운트경로/$(date +%Y-%m-%d)</code> 해서 폴더를 만들고, 그 안에 <code>cp</code>로 로그 파일을 복사하면 돼요.</p></li></ul>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<strong>cronjob은 무조건 복사를 담당해? 아니지 않아?</strong></p><p>맞아요, CronJob 자체는 "복사"라는 개념을 전혀 몰라요. CronJob은 그냥 "정해진 시간마다 이 작업을 실행해라"라는 <strong>예약 알람</strong> 기능일 뿐이에요. 이번 문제에서 우리가 그 안에 넣을 명령어가 우연히 "로그 파일 복사하기"였을 뿐이지, CronJob이 복사 전용 도구는 아니에요. 예를 들어 같은 CronJob으로 "매일 자정에 오래된 데이터 삭제해라"도 시킬 수 있고, "매주 리포트 만들어서 이메일 보내라"도 시킬 수 있어요. 지금은 그 안에 넣는 내용이 백업 스크립트인 것뿐이에요.</p>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<strong>hostpath는 여전히 이해가 안 돼. cronjob이 왜 worker1에서 돌아야 하는지는 이해 됐어. 근데 노드들 간에도 통신은 가능하지 않아? 왜 같은 노드에서 돌아야해?</strong></p><p><strong>노드 간 통신은 되는데, hostPath는 그 통신을 안 써요</strong></p><p>맞아요, 노드끼리 네트워크 통신은 당연히 가능해요 (그래야 클러스터가 돌아가죠). 근데 <code>hostPath</code>라는 기능 자체가 "네트워크를 아예 안 쓰고, 내가 지금 서 있는 서버의 로컬 디스크에 뚫린 구멍으로 바로 들여다보기"로 설계된 거예요.</p><p>비유하면: 노드 간 통신이 "전화 걸기"라면, hostPath는 "옆방으로 통하는 벽에 난 구멍"이에요. 전화(네트워크)는 다른 건물(다른 노드)에도 걸 수 있지만, 벽 구멍은 물리적으로 바로 붙어있는 옆방(같은 서버의 디스크)만 볼 수 있어요. hostPath는 애초에 "전화기"가 없어요, "구멍"만 있어요. 그래서 다른 노드 디스크는 절대 못 봐요 — 이건 통신이 안 돼서가 아니라, hostPath라는 도구 자체가 그런 기능을 안 가지고 있어서예요.</p><p>(참고로 쿠버네티스엔 NFS 같은, 네트워크로 다른 서버 디스크에도 접근 가능한 다른 볼륨 종류도 있어요. 근데 이번 문제는 hostPath를 쓰라고 했으니 그 제약을 그대로 따르는 거예요.)</p>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<strong>configmap은 cronjob을 통해 기록한 로그를 worker2에 "백업"하는 개념인 거지? 근데 그 백업하는 명령어를 configmap에 담아두고 사용한다는 거고?</strong></p><p>거의 맞았는데 한 가지만 정정할게요. "worker2에 백업"은 이제 아니고 (앞서 정리한 대로 다 worker1 안에서 폴더만 나뉘는 거였죠), ConfigMap은 그냥 <strong>"복사 명령어(스크립트)를 담아두는 보관함"</strong>이에요. 후반부에 말씀하신 "백업하는 명령어를 configmap에 담아두고 사용한다"—이건 정확해요. YAML 안에 명령어를 직접 박아넣는 대신, ConfigMap이라는 별도 오브젝트에 스크립트 텍스트를 저장해두고, CronJob이 그걸 파일처럼 불러와서 실행하는 방식이에요.</p>
</div>

# 2. 정적 프로비저닝

- 폴더 `static-provisioning-chart`
- 22일 실습에서 `static-.yaml` 전부 복사해서 `templates` 에 넣기

## 2.0. 가이드라인

### 2.0.1. 폴더 구조

```yaml
static--provisioning-chart 
├── Chart.yaml
└── templates
    ├── static-pod.yaml
    ├── static-volume-pv.yaml
    ├── static-volume-pvc.yaml
    └── static-volume-storageclass.yaml
```

### 2.0.1 `static-volume.yaml` 로 통합

- `helm` 문법 연습
  - {{- $global := .Values.global }}, {{- $deployment := .Values.deployment}} 등으로 상단 선언해서 사용
  - {{to yaml}}
  - range 문법

### 2.0.2. `static-pod.yaml` 를 deployment로 전환하여 배포

- replicas: 1개
- name: pod→ deploy로 수정

### 2.0.3. 과정 이해하기

#### 2.0.3.1. 정적 프로비저닝 Static Provisioning

`PV(PersistentVolume)` 을 관리자가 미리 만들어두고, `PVC(PersistentVolumeClaim)` 가 그걸 수동으로 바인딩해서 사용하는 방식

vs. 동적 프로비저닝은 StorageClass가 PV를 자동 생성

#### **2.0.3.2. Helm 패키징 연습**

기존에 따로따로 `kubectl apply` 하던 정적 프로비저닝 리소스들(PV, PVC, Pod, StorageClass)을 Helm 차트 구조(`Chart.yaml` + `templates/`)로 옮기는 거야. 즉 "날 것의 YAML"을 "재사용 가능한 템플릿"으로 바꾸는 연습.

그 다음 2.2에서는 여러 YAML을 `static-volume.yaml` 하나로 합치면서 Helm 문법 3가지를 연습해:

- 변수 선언: `{{- $global := .Values.global }}` 처럼 `.Values` 안의 값을 짧은 변수명으로 꺼내 쓰기
- `{{ toYaml ... }}`: Values에 있는 객체(맵/리스트)를 YAML 블록으로 그대로 찍어내기 (예: labels, resources 같은 중첩 구조)
- `range`: 리스트를 순회하면서 반복되는 YAML 블록 생성 (예: 여러 개의 volumeMount나 포트를 반복 생성할 때)

#### **2.0.3.3 Pod → Deployment 전환 (2.3)**

Pod는 컨트롤러가 없어서 죽으면 그걸로 끝이야. Deployment로 감싸면 ReplicaSet이 생성/관리를 책임지고, `replicas`, `selector`, `template` 구조가 추가돼. 이 구조적 차이를 직접 손으로 바꿔보면서 이해하는 게 목적.

## 2.1. 풀이과정 (deployment)

### 2.1.1. 일단 deployment 파일 구조 뽑아와서 비교하기

```yaml
# deploy.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  creationTimestamp: null
  labels:
    app: static-deploy
  name: static-deploy
spec:
  replicas: 1
  selector:
    matchLabels:
      app: static-deploy
  strategy: {}
  template:
    metadata:
      creationTimestamp: null
      labels:
        app: static-deploy
    spec:
      containers:
      - image: busybox
        name: busybox
        resources: {}
status: {}
```

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>⁉️<strong>Deployment는 왜 Pod와 달리 "이 Pod들을 몇 개 유지할지"와 "어떤 Pod를 내가 관리하는 대상으로 볼지"를 명시해야 할까? (</strong><code>replicas</code><strong>, </strong><code>selector</code><strong>가 왜 필요한지에 대한 질문)</strong></p><hr><p>deployment는 pod를 관리하는 도구라서, pod를 몇 개 복사하고 (replicas), 어떤 파드를 선택할지 명시되어야 하기 때문이야.</p><hr><p>정확해.</p><ul class="tight" data-tight="true"><li><p><strong>replicas</strong>: 몇 개 복제할지</p></li><li><p><strong>selector.matchLabels</strong>: Deployment가 "내가 관리하는 Pod"를 찾을 때 쓰는 라벨 필터</p></li><li><p><strong>template.metadata.labels</strong>: 실제 생성되는 Pod에 붙는 라벨</p></li></ul><p>여기서 제일 중요한 규칙 하나: <code>selector.matchLabels</code><strong>와 </strong><code>template.metadata.labels</code><strong>는 반드시 일치해야 해.</strong> 안 그러면 Deployment가 자기가 만든 Pod를 못 찾아서 에러남.</p><p></p>
</div>

```yaml
# static-pod.yaml
apiVersion: v1
kind: pod
metadata:
  name: k8s-pod
  labels:
    name: app
spec:
  containers:
  - name: app
    image: busybox
    command: ['sh', '-c', 'echo "Platform as a service!" > /mnt/k8s-1.log && sleep 3600']
    volumeMounts:
      - name: k8s-local-volume
        mountPath: /mnt
  volumes:
    - name: k8s-local-volume
      persistentVolumeClaim:
        claimName: k8s-pvc1
---
apiVersion: v1
kind: Pod
metadata:
  name: k8s-pod2
  labels:
    name: app
spec:
  containers:
  - name: app
    image: busybox
    command: ["/bin/sh", "-c"]
    args:
      - while true; do
          date >> /mnt/k8s-2.log;
          sleep 10;
        done
    volumeMounts:
      - name: k8s-local-volume
        mountPath: /mnt
  volumes:
    - name: k8s-local-volume
      persistentVolumeClaim:
        claimName: k8s-pvc2
---
apiVersion: v1
kind: Pod
metadata:
  name: k8s-pod3
  labels:
    name: app
spec:
  containers:
  - name: app
    image: nginx
    volumeMounts:
      - name: k8s-local-volume
        mountPath: /var/log/nginx
  volumes:
    - name: k8s-local-volume
      persistentVolumeClaim:
        claimName: k8s-pvc3
```

### 2.1.2. pod → deploy 옮겨가기

#### 2.1.2.1. `pod1` 을 `deployment` 뼈대로 옮긴다면?

```yaml
# pod1
metadata:
  name: k8s-pod1
  labels:
    name: app
spec:
  containers: ...
  volumes: ...
```

```yaml
# static-deploy.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  creationTimestamp: null
  labels:
    app: static-deploy
  name: static-deploy
spec:
  replicas: 1
  selector:
    matchLabels:
      app: static-deploy
  strategy: {}
  template: # pod1의 metadata 
					  단, template.metadata는 name을 안 넣는게 정석. 
						deploymen의 (정확히는 ReplicaSet)가 Pod를 만들 때 이름 뒤에 랜덤 해시를 붙여서 자동 생성하기 때문. 
						따라서 template.metadata엔 보통 labels만 있고, name은 최상위 metadata.name에만 들어감
    metadata:
      creationTimestamp: null
      labels:
        app: static-deploy
    spec: # pod1의 spec 
      containers:
      - image: busybox
        name: busybox
        resources: {}
status: {}
```

#### 2.1.2.2. pod1/2/3을 비교하면 서로 다른 점은?

```yaml
apiVersion: v1
kind: pod
metadata:
  name: k8s-pod
  labels:
    name: app
spec:
  containers:
  - name: app
    image: busybox
    command: ['sh', '-c', 'echo "Platform as a service!" > /mnt/k8s-1.log && sleep 3600']
    volumeMounts:
      - name: k8s-local-volume
        mountPath: /mnt
  volumes:
    - name: k8s-local-volume
      persistentVolumeClaim:
        claimName: k8s-pvc1
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: k8s-pod2
  labels:
    name: app
spec:
  containers:
  - name: app
    image: busybox
    command: ["/bin/sh", "-c"]
    args:
      - while true; do
          date >> /mnt/k8s-2.log;
          sleep 10;
        done
    volumeMounts:
      - name: k8s-local-volume
        mountPath: /mnt
  volumes:
    - name: k8s-local-volume
      persistentVolumeClaim:
        claimName: k8s-pvc2
```

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: k8s-pod3
  labels:
    name: app
spec:
  containers:
  - name: app
    image: nginx
    volumeMounts:
      - name: k8s-local-volume
        mountPath: /var/log/nginx
  volumes:
    - name: k8s-local-volume
      persistentVolumeClaim:
        claimName: k8s-pvc3
```

⇒ 차이점

- [metadata.name](http://metadata.name)
- spec.containers.image
- spec.containers.command
- spec.containers.volumeMounts
- spec.containers.args
- spec.volumes.persistentVolumeClaim.claimName

#### 2.1.2.3.위에서 본 차이점을 토대로 `deploy.yaml` 파일 하드코딩

→ `static-deploy.yaml` 작성해보기

```yaml
# static-deploy1.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: static-deploy
  name: static-deploy
spec:
  replicas: 1
  selector:
    matchLabels:
      app: static-deploy
  template: # pod1의 metadata
            # 단, template.metadata는 name을 안 넣는게 정석.
						# deploymen의 (정확히는 
            # ReplicaSet)가 Pod를 만들 때 이름 뒤에 랜덤 해시를 붙여서 자동 생성하기 때문. 
						# 따라서 template.metadata엔 보통 labels만 있고, name은 최상위 metadata.name에만 들어감
    metadata:
      labels:
        app: static-deploy
    spec: # pod1의 spec 
      containers:
      - image: busybox
        name: app
        command: ['sh', '-c', 'echo "Platform as a service!" > /mnt/k8s-1.log && sleep 3600']
        volumeMounts:
          - name: k8s-local-volume
            mountPath: /mnt
        resources: {}
      volumes:
        - name: k8s-local-volume
          persistentVolumeClaim:
            claimName: k8s-pvc1
status: {}
```

```yaml
# static-deploy2.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: static-deploy2
  name: static-deploy2
spec:
  replicas: 1
  selector:
    matchLabels:
      app: static-deploy2
  template: # pod2의 metadata
    metadata:
      labels:
        app: static-deploy2
    spec: # pod2의 spec 
      containers:
      - image: busybox
        name: app
        command: ["/bin/sh", "-c"]
        args:
            - while true; do
                date >> /mnt/k8s-2.log;
                sleep 10;
              done
        volumeMounts:
          - name: k8s-local-volume
            mountPath: /mnt
        resources: {}
      volumes:
        - name: k8s-local-volume
          persistentVolumeClaim:
            claimName: k8s-pvc2
```

```yaml
# static-deploy3.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: static-deploy3
  name: static-deploy3
spec:
  replicas: 1
  selector:
    matchLabels:
      app: static-deploy3
  template: # pod3의 metadata
    metadata:
      labels:
        app: static-deploy3
    spec: # pod3의 spec 
      containers:
      - image: nginx
        name: app
        volumeMounts:
          - name: k8s-local-volume
            mountPath: /var/log/nginx
      volumes:
        - name: k8s-local-volume
          persistentVolumeClaim:
            claimName: k8s-pvc3
```

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡<strong>문법 검증</strong></p><pre><code class="language-yaml">kubectl apply --dry-run=client -f</code></pre><pre><code class="language-yaml">ubuntu@jiseul494-master:~/20260728/static-provisioning-chart/templates$ k apply --dry-run=client -f static-deploy.yaml
deployment.apps/static-deploy created (dry run)
</code></pre><p><code>ubuntu@jiseul494-master:~/20260728/static-provisioning-chart/templates$ k apply --dry-run=client -f static-deploy2.yaml<br>deployment.apps/static-deploy2 created (dry run)</code></p><p><code>ubuntu@jiseul494-master:~/20260728/static-provisioning-chart/templates$ k apply --dry-run=client -f static-deploy3.yaml<br>deployment.apps/static-deploy3 created (dry run)</code></p><p></p>
</div>

#### 2.1.3. 변수화 (`values.yaml`)

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡 여기서 까다로운 지점 하나: pod3(nginx)는 <code>command</code>도 <code>args</code>도 아예 없어. 근데 pod1은 <code>command</code>만 있고, pod2는 <code>command</code>+<code>args</code> 둘 다 있어.<br>만약 <code>values.yaml</code>에 리스트로 이 3개를 넣고 <code>range</code>로 템플릿 하나를 돌린다면, pod3 차례에서 <code>command</code>/<code>args</code> 필드는 어떻게 처리해야 할까? 무조건 두 필드를 다 출력하되 비워두면 될까, 아니면 값이 있을 때만 필드 자체를 출력해야 할까?<br>(힌트: Pod의 <code>command</code>/<code>args</code>를 실제로 빈 값 <code>[]</code>으로 넣으면 컨테이너 동작이 어떻게 될지 생각해봐.)</p><p>필드를 출력하되 비워두어도 실제로 동작은 해 — <code>command</code>/<code>args</code>를 빈 리스트(<code>[]</code>)로 두면 길이가 0이라서 kubelet이 "지정 안 한 것"과 똑같이 취급하고 이미지의 기본 ENTRYPOINT/CMD를 그대로 써. 그래서 pod3 케이스에서 결과적으로 문제는 안 생겨.</p><p>근데 이게 "일반적인 규칙"으로 확장 가능할까? 예를 들어 나중에 다른 필드(가령 <code>env</code>, <code>ports</code>, <code>resources.limits</code> 등)를 템플릿화할 때도 "값 없으면 그냥 빈 값으로 찍어도 문제없다"가 항상 성립할까? (힌트: 모든 k8s 필드가 command/args처럼 "비어있으면 무시된다"는 동작을 하진 않아. 예를 들면 <code>selector.matchLabels: {}</code>처럼 비면 아예 다른 의미가 되거나 에러가 나는 필드도 있어.)</p><p>그래서 Helm 템플릿을 짤 때의 일반적인 원칙은: <strong>값이 없으면 필드 자체를 아예 안 찍는 게 더 안전하고 명확해.</strong> 이때 쓰는 게 <code>{{- if }}</code> 조건문이야. 대략 이런 형태:</p><pre><code class="language-yaml">{{- if .command }}
command: {{ toYaml .command | nindent 8 }}
{{- end }}</code></pre><p>이렇게 하면 <code>.command</code> 값이 없는 pod3 차례에선 그 줄 자체가 아예 생성 안 돼.</p><p>정리하면, <code>range</code>로 3개를 순회하는 템플릿을 짤 때 이런 조건 분기(<code>if</code>)가 필요해질 거야. 자, 이제 실제로 <code>values.yaml</code>을 채워볼 차례인데 — 아까 내가 제안했던 구조 기억나?</p><pre><code class="language-yaml">deployments:
  - name: ...
    image: ...
    command: [...]
    args: [...]
    claimName: ...</code></pre><p>이걸 pod1/2/3 실제 값으로 채워보자.</p>
</div>

#### 2.1.3.1 `values.yaml` ver.1

```yaml
# values.yaml
global:
  replicas: 1
  containerName: app
  volumeName: k8s-local-volume
  
deploy1:
  name: static-deploy1
  containerImage: busybox
  command: ['sh', '-c', 'echo "Platform as a service!" > /mnt/k8s-1.log && sleep 3600']
  mountPath: /mnt
  clamName: k8s-pvc1
  
deploy2:
  containerImage: busybox
  name: static-deploy2
  command: ["/bin/sh", "-c"]
  mountPath: /mnt
  clamName: k8s-pvc2
  args:
      - while true; do
          date >> /mnt/k8s-2.log;
          sleep 10;
        done
        
deploy3:
  containerImage: nginx
  name: static-deploy3
  mountPath: /var/log/nginx
  clamName: k8s-pvc3
```

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡변수 선정 자체(global로 공통값 뽑고, 각 deploy별로 다른 값 분리)는 잘했어. 근데 짚을 점이 있어.</p><p><strong>구조 - map vs list</strong></p><p>지금은 <code>deploy1</code>, <code>deploy2</code>, <code>deploy3</code>라는 <strong>개별 키(map)</strong>로 나눴어. 근데 우리가 하려는 건 <code>range</code>로 반복문 돌려서 하나의 템플릿으로 N개를 찍어내는 거잖아.</p><p>질문: <code>deploy1</code>/<code>deploy2</code>/<code>deploy3</code>처럼 이름이 다 다른 개별 키 형태라면, <code>range</code>로 이걸 순회하려면 어떻게 해야 할까? 그리고 나중에 <code>deploy4</code>가 추가되면 템플릿 코드도 같이 손봐야 할까, 아니면 안 건드려도 될까?</p><p>(힌트: <code>range</code>는 보통 <strong>리스트(배열)</strong> 를 순회할 때 제일 깔끔해. <code>deployments:</code> 라는 하나의 키 밑에 리스트로 3개를 넣는 형태와 비교해서 어느 쪽이 "새 항목 추가해도 템플릿은 안 건드려도 되는" 구조에 더 가까울지 생각해봐.)</p>
</div>

#### 2.1.3.2 `values.yaml` ver.2

```yaml
# values.yaml
global:
  replicas: 1
  containerName: app
  volumeName: k8s-local-volume
  
deploy:
  - name: static-deploy1
    containerImage: busybox
    command: ['sh', '-c', 'echo "Platform as a service!" > /mnt/k8s-1.log && sleep 3600']
    mountPath: /mnt
    claimName: k8s-pvc1
  - name: static-deploy2
    containerImage: busybox
    command: ["/bin/sh", "-c"]
    mountPath: /mnt
    claimName: k8s-pvc2
    args:
        - while true; do
            date >> /mnt/k8s-2.log;
            sleep 10;
          done
  - name: static-deploy3
    containerImage: nginx
    mountPath: /var/log/nginx
    claimName: k8s-pvc3
```

### 2.1.4. 템플릿 작성 (`deploy.yaml`)

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡템플릿 작성으로 넘어가기 전에 중요한 질문 하나. <code>range</code>는 Go 템플릿 문법인데, 이게 반복문 안에서 <code>.</code>(dot, 현재 컨텍스트)를 <strong>바꿔버려</strong>.</p><pre><code class="language-yaml">{{- $global := .Values.global }}
{{- range .Values.deploy }}
  ... 여기 안에서 . 은 뭘 가리킬까? 
{{- end }}</code></pre><p><code>range .Values.deploy</code> 블록 <strong>안에서</strong> <code>.</code>은 이제 뭘 가리키게 될까? (전체 <code>.Values</code>? 아니면 리스트의 각 항목 하나, 예를 들면 <code>{name: static-deploy1, containerImage: busybox, ...}</code>?)</p><p>그리고 만약 그 안에서 <code>global.replicas</code> 값이 필요하면 <code>.Values.global.replicas</code>라고 써도 될까, 아니면 왜 미리 <code>$global</code>이라는 변수로 빼놨어야 했을까?</p>
</div>

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡<strong>Helm 의 컨텍스트 (</strong><code>.</code><strong>) 개념</strong></p><p><strong>1. </strong><code>.</code><strong> (dot)은 "지금 내가 보고 있는 데이터 덩어리"를 가리키는 변수</strong></p><p>템플릿 최상위에서 <code>.</code>은 전체 객체를 가리킴. 그 안에 <code>.Values</code>, <code>.Release</code>, <code>.Chart</code> 같은 게 다 들어있음. 그래서 최상위에서는 <code>.Values.global.replicas</code>처럼 써서 값에 접근함.</p><p><strong>2. </strong><code>range</code><strong>, </strong><code>with</code><strong> 같은 블록에 들어가면 </strong><code>.</code><strong>이 재정의(rebind)</strong></p><pre><code class="language-yaml">{{- range .Values.deploy }}
  여기 안에서는 . 이 더 이상 전체 객체가 아니라
  .Values.deploy 리스트의 "현재 순회 중인 항목 1개"가 됨
{{- end }}</code></pre><p>e.g. <code>.Values.deploy</code>가 이런 리스트라면:</p><pre><code class="language-yaml">deploy:
  - name: static-deploy1
    containerImage: busybox
    ...
  - name: static-deploy2
    ...</code></pre><p><code>range</code> 블록 안 첫 번째 순회에서 <code>.</code>은 <code>{name: static-deploy1, containerImage: busybox, ...}</code> 이 객체 자체가 됨. 그래서 안에서는 <code>.name</code>, <code>.containerImage</code>라고 바로 쓰면 됨 (<code>.Values.deploy.name</code>이 아니라!).</p><p><strong>3. 문제: </strong><code>range</code><strong> 안에서는 </strong><code>.Values</code><strong>가 사라져.</strong></p><p><code>.</code>이 리스트 항목으로 바뀌어버렸으니까, <code>range</code> 블록 안에서 <code>.Values.global.replicas</code>라고 쓰면 에러 남. 왜냐하면 지금 <code>.</code>은 <code>{name: ..., containerImage: ...}</code> 객체인데, 이 객체 안엔 <code>Values</code>라는 키가 없기때문.</p><p><strong>4. 그래서 </strong><code>$변수</code><strong>가 필요함.</strong></p><p>Go 템플릿에서 <code>$</code>로 시작하는 이름은 <strong>사용자가 선언한 변수</strong>고, <code>range</code>/<code>with</code>가 <code>.</code>을 바꿔도 <strong>변수 값은 그대로 유지됨</strong></p><pre><code class="language-yaml">{{- $global := .Values.global }}
{{- range .Values.deploy }}
replicas: {{ $global.replicas }}
name: {{ .name }}
{{- end }}</code></pre><ul class="tight" data-tight="true"><li><p><code>range</code> 밖에서 <code>$global</code>에 <code>.Values.global</code>을 미리 담아둠</p></li><li><p><code>range</code> 안에서 <code>.</code>은 리스트 항목(바뀜), <code>$global</code>은 안 바뀌고 그대로 접근 가능</p></li></ul><p>(참고로 <code>$</code> 하나만 쓰면 "최상위 루트 컨텍스트"를 가리키는 특수 변수라서, <code>range</code> 안에서도 언제든 <code>$.Values.global.replicas</code>라고 쓸 수도 잇음. <code>$global</code>을 미리 빼두는 건 그냥 더 짧게 쓰기 위한 관례.)</p>
</div>

#### 2.1.4.1. `deploy.yaml` (변수화된 템플릿) ver.1

```yaml
# deploy.yaml
{{- with .Values.global }}
{{- $global := .Values.global }}

apiVersion: apps/v1
kind: Deployment
{{- range .Values.deploy}}
metadata:
  labels:
    app: {{ .name }}
  name: {{ .name }}
spec:
  replicas: {{ $global.replicas }}
  selector:
    matchLabels:
      app: {{ .name }}
  template: # pod의 metadata
    metadata:
      labels:
        app: {{ .name }}
    spec: # pod의 spec 
      containers:
      - image: {{ .containerImage }}
        name: {{ $global.containerName }}
        {{- if .command }}
        command: {{ toYaml .command | nindent 8 }}
        {{- end }}
        {{- if .args }}
        args: {{ .args }}
        {{- end }}
        volumeMounts:
          - name: {{ $global.volumeName }}
            mountPath: {{ .mountPath }}
      volumes:
        - name: {{ $global.volumeName }}
          persistentVolumeClaim:
            claimName: {{ .claimName }}
{{- end }}
{{- end }}
```

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡<strong>1. </strong><code>with .Values.global</code><strong>이 문제야.</strong></p><p><code>with</code>도 <code>range</code>처럼 <code>.</code>을 재정의해. <code>with .Values.global</code> 블록 안에서는 <code>.</code>이 이제 global 객체 자체(<code>{replicas: 1, containerName: app, ...}</code>)가 돼. 근데 그 안에서 <code>.Values.global</code>이라고 다시 쓰면? global 객체 안에 <code>Values</code>라는 키가 없으니까 에러 나. 그리고 이 <code>with</code> 블록 안에서 나중에 <code>.Values.deploy</code>로 range 돌리는 것도 마찬가지로 깨져.</p><p>→ <code>with</code>는 여기서 아예 필요 없어. <code>$global := .Values.global</code>은 <strong>최상위 컨텍스트(</strong><code>.</code><strong>이 아직 root인 상태)</strong> 에서 선언하면 끝이야. <code>with</code> 지우고, 중복으로 두 번 선언한 것도 하나로 줄여봐.</p><p>최상위 컨텍스트에서 선언한 뒤에는 end로 닫아줄 필요 없음</p><p><strong>2. </strong><code>apiVersion</code><strong>/</strong><code>kind</code><strong>가 </strong><code>range</code><strong> 밖에 있어.</strong></p><p>지금 구조는:</p><pre><code>apiVersion: apps/v1
kind: Deployment
{{- range .Values.deploy}}
metadata: ...
spec: ...
{{- end }}</code></pre><p>이러면 <code>apiVersion</code>/<code>kind</code>는 딱 한 번만 찍히고, <code>metadata</code>/<code>spec</code>이 3번 반복돼서 붙어버려. 근데 우리가 만들고 싶은 건 <strong>완전히 독립된 Deployment 문서 3개</strong>잖아. 각 문서는 <code>apiVersion</code>, <code>kind</code>, <code>metadata</code>, <code>spec</code>을 전부 다 가지고 있어야 하고, 문서 사이에 <code>---</code> 구분자도 있어야 해.</p><p>→ <code>apiVersion</code>, <code>kind</code>를 <code>range</code> <strong>안으로</strong> 옮기고, 각 반복 시작 부분에 <code>---</code>를 넣어야 해. (<code>range</code> 시작 직후에 <code>---</code>를 두면 3번 다 잘 찍혀.)</p><p><strong>3. </strong><code>args: {{ .args }}</code></p><p><code>command</code>는 <code>toYaml .command | nindent 8</code>로 잘 처리했는데, <code>args</code>는 그냥 <code>{{ .args }}</code>로만 되어 있어. <code>.args</code>도 리스트니까 <code>command</code>랑 똑같은 방식으로 처리해야 하지 않을까? 왜 그런지 이유도 한번 생각해보고 고쳐봐.</p>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<code>toYaml</code><strong> / </strong><code>nindent</code><strong>가 왜 필요한지</strong></p><p><code>.command</code> 값은 Helm 내부적으로 리스트(배열) 객체야. 이걸 그냥 <code>{{ .command }}</code>라고 찍으면 Go 템플릿 기본 문자열 변환이 적용돼서 <code>[sh -c echo ...]</code> 같은 이상한 형태로 나와. YAML이 인식하는 리스트 문법이 아니야.</p><p><code>toYaml</code>은 "이 값을 YAML 문법에 맞는 텍스트로 바꿔줘"라는 Helm 함수야. <code>toYaml .command</code>를 하면:</p><pre><code>- sh
- -c
- echo "Platform as a service!" &gt; /mnt/k8s-1.log &amp;&amp; sleep 3600</code></pre><p>이렇게 각 항목이 <code>-</code> 로 시작하는 제대로 된 YAML 리스트 텍스트(문자열)로 변환돼.</p><p>근데 이 텍스트를 그냥 <code>command:</code> 뒤에 붙이면 들여쓰기가 하나도 안 된 상태(맨 왼쪽 시작)라 문제가 생겨. <code>nindent 8</code>은 두 가지 일을 해: (1) 앞에 줄바꿈을 하나 넣고 (2) 모든 줄 앞에 8칸 공백을 붙여줘. 그래서 결과가:</p><pre><code class="language-yaml">command:
        - sh
        - -c
        - echo "..."</code></pre><p>이렇게 <code>command:</code> 키 밑에 제대로 들여쓰기된 블록으로 들어가. (8인 이유는 이 템플릿에서 <code>command:</code>가 8칸 들여쓰기 위치에 있어서, 그 리스트 항목들도 같은 열에 맞춘 거야.)</p>
</div>

<div color="red" data-type="callout" data-color="red" class="callout callout-red">
<p>❓<code>--</code><strong>가 왜 필요한지</strong></p><p>YAML 파일 하나에 여러 개의 독립된 문서(리소스)를 넣을 때, <code>---</code>(줄에 딱 세 개의 하이픈만)로 구분해줘야 kubectl/Helm이 "여기서 문서 하나 끝, 다음 문서 시작"으로 인식해. <code>range</code>로 3번 반복하면 Deployment 객체 3개가 생기는데, 구분자 없이 이어붙이면 문법적으로 뒤죽박죽 하나의 문서로 잘못 파싱돼. 그래서 매 반복 시작에 <code>---</code>를 찍어주는 거야. (참고: 파일 맨 처음에 <code>---</code>가 와도 무해해서, 매 반복마다 앞에 붙이는 게 제일 간단한 패턴이야.)</p>
</div>

#### 2.1.4.1. `deploy.yaml` (변수화된 템플릿) ver.2

```yaml
# deploy.yaml
{{- $global := .Values.global }}

{{- range .Values.deploy}}
--- 
apiVersion: apps/v1
kind: Deployment
metadata:
  labels:
    app: {{ .name }}
  name: {{ .name }}
spec:
  replicas: {{ $global.replicas }}
  selector:
    matchLabels:
      app: {{ .name }}
  template: # pod의 metadata
    metadata:
      labels:
        app: {{ .name }}
    spec: # pod의 spec 
      containers:
      - image: {{ .containerImage }}
        name: {{ $global.containerName }}
        {{- if .command }}
        command: {{ toYaml .command | nindent 8 }}
        {{- end }}
        {{- if .args }}
        args: {{ toYaml .args | nindent 8 }}
        {{- end }}
        volumeMounts:
          - name: {{ $global.volumeName }}
            mountPath: {{ .mountPath }}
      volumes:
        - name: {{ $global.volumeName }}
          persistentVolumeClaim:
            claimName: {{ .claimName }}
{{- end }}
```

## 2.2. 풀이과정 (pvc)

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡<strong>PV/PVC/StorageClass가 왜 필요한지</strong></p><p>컨테이너(Pod)는 기본적으로 "일회성"이야. Pod가 재시작되면 그 안의 파일은 다 날아가. 그런데 로그 파일처럼 재시작해도 남아있어야 하는 데이터가 있으면, Pod 바깥의 "영구 저장 공간"에 써야 해. 이게 Volume이고, 그 중 Pod가 죽어도 데이터가 살아남는 걸 PersistentVolume(PV)라고 해.</p><p>역할 분담:</p><ul class="tight" data-tight="true"><li><p><strong>PV</strong>: 관리자가 미리 준비해두는 "실제 저장 공간 한 덩어리" (여기선 워커 노드의 로컬 디스크 경로 하나하나)</p></li><li><p><strong>PVC</strong>: 사용자(Pod)가 "이만큼 용량의 저장 공간 하나 주세요"라고 요청하는 표(claim)</p></li><li><p><strong>StorageClass</strong>: PV들을 묶는 분류/정책 (여기선 "정적으로 만든 것들"이라는 표시 역할)</p></li><li><p>Pod는 PVC 이름만 알면 되고, PVC가 알아서 조건에 맞는 PV랑 바인딩돼</p></li></ul><p><strong>바인딩 원리</strong>: PVC가 생성되면 k8s가 같은 <code>storageClassName</code>을 가진 PV들 중에서, 요청한 용량(<code>requests.storage</code>) 이상이고 <code>accessModes</code>가 맞는 PV를 찾아서 자동으로 짝지어줘(바인딩).</p>
</div>

### 2.2.1. 소스코드 살펴보기

#### 2.2.1.1. `static-volume-pv.yaml`

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: k8s-pv1
spec:
  storageClassName: k8s-storageclass
  persistentVolumeReclaimPolicy: Delete
  capacity:
    storage: 1G
  accessModes:
    - ReadWriteOnce
  local:
    path: /data/volumes/pv1
  nodeAffinity:
    required:
      nodeSelectorTerms:
      - matchExpressions:
        - key: kubernetes.io/hostname
          operator: In
          values:
          - anhyunji494-worker1
---
apiVersion: v1
kind: PersistentVolume
metadata:
  name: k8s-pv2
spec:
  storageClassName: k8s-storageclass
  persistentVolumeReclaimPolicy: Delete
  capacity:
    storage: 2G
  accessModes:
    - ReadWriteOnce
  local:
    path: /data/volumes/pv2
  nodeAffinity:
    required:
      nodeSelectorTerms:
      - matchExpressions:
        - key: kubernetes.io/hostname
          operator: In
          values:
          - anhyunji494-worker2
---
apiVersion: v1
kind: PersistentVolume
metadata:
  name: k8s-pv3
spec:
  storageClassName: k8s-storageclass
  persistentVolumeReclaimPolicy: Delete
  capacity:
    storage: 3G
  accessModes:
    - ReadWriteOnce
  local:
    path: /data/volumes/pv3
  nodeAffinity:
    required:
      nodeSelectorTerms:
      - matchExpressions:
        - key: kubernetes.io/hostname
          operator: In
          values:
          - anhyunji494-worker3
```

#### 2.2.1.2. `static-volume-pvc.yaml`

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: k8s-pvc1
spec:
  storageClassName: k8s-storageclass
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1G
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: k8s-pvc2
spec:
  storageClassName: k8s-storageclass
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 2G
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: k8s-pvc3
spec:
  storageClassName: k8s-storageclass
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 3G
```

#### 2.2.1.3. `static-volume-storageclass.yaml`

```yaml
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: k8s-storageclass
  annotations:
    storageclass.kubernetes.io/is-default-class: 'true'
provisioner: kubernetes.io/no-provisioner
reclaimPolicy: Delete
volumeBindingMode: Immediate
```

#### → 어떻게 템플릿화 하지?

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡<strong>PV 3개끼리</strong>: <code>storageClassName</code>(전부 <code>k8s-storageclass</code>), <code>persistentVolumeReclaimPolicy</code>(전부 <code>Delete</code>), <code>accessModes</code>(전부 <code>ReadWriteOnce</code>) — 이건 다 똑같아. 다른 건 <code>name</code>, <code>capacity.storage</code>, <code>local.path</code>, <code>nodeAffinity</code>의 노드 이름 뿐.</p><p><strong>PVC 3개끼리</strong>: <code>storageClassName</code>, <code>accessModes</code>도 똑같음. 다른 건 <code>name</code>, <code>resources.requests.storage</code>.</p><p><strong>StorageClass</strong>: <code>name</code>이 <code>k8s-storageclass</code>인데, 이 이름이 PV/PVC 6곳에서 전부 반복돼서 나와. (<code>storageClassName: k8s-storageclass</code>가 6번!) 이것도 "값은 같지만 여러 군데서 반복"되는 케이스라, 변수화하면 나중에 이름 하나 바꿀 때 한 곳만 고치면 되니까 편해져.</p>
</div>

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡PV랑 PVC는 여전히 <strong>서로 다른 별개의 리소스</strong>로 만들어져야 해 (그건 안 바뀌어).</p><p>내가 말한 "합치기"는 <code>values.yaml</code><strong>이라는 데이터 구조</strong>에서의 얘기야. <code>values.yaml</code>은 k8s 리소스 종류랑 1:1로 맞출 필요가 없는 그냥 <strong>순수 데이터(설정값 모음)</strong>야. 템플릿이 그 데이터를 갖고 뭘 몇 개를 만들지는 템플릿 작성자 마음이야.</p><p>그러니까 이런 그림이야:</p><pre><code class="language-yaml">volumes:
  - pvName: k8s-pv1
    claimName: k8s-pvc1
    storage: 1G
    path: /data/volumes/pv1
    nodeName: jinyung0101-worker1
  - pvName: k8s-pv2
    claimName: k8s-pvc2
    storage: 2G
    ...</code></pre><p>여기서 리스트 항목 하나("세트")는 <code>pv1</code>과 <code>pvc1</code> 둘 다에 필요한 값을 <strong>한꺼번에</strong> 담고 있어. 그리고 템플릿에서는:</p><pre><code class="language-yaml">{{- range .Values.volumes }}
---
kind: PersistentVolume
...
  name: {{ .pvName }}
  ...
---
kind: PersistentVolumeClaim
...
  name: {{ .claimName }}
  ...
{{- end }}</code></pre><p>이렇게 <code>range</code> 한 번 반복(iteration)마다 <strong>PV 하나 + PVC 하나, 총 2개의 리소스</strong>를 찍어내는 거야. Deployment 때는 "1개 항목 → 1개 리소스"였는데, 이번엔 "1개 항목 → 2개 리소스(PV+PVC)"인 거지. <code>range</code>는 반복 횟수만 정할 뿐, 그 안에서 YAML 문서를 몇 개 찍든 자유야.</p>
</div>

<div color="yellow" data-type="callout" data-color="yellow" class="callout callout-yellow">
<p>💡리소스 스펙상 항상 고정인 문법 (apiVersion, kind, key, operator, matchExpressions 구조 등) → 템플릿에 그대로 하드코딩</p><ul class="tight" data-tight="true"><li><p>값 자체가 실제 "설정"이고, 재사용되거나 나중에 바뀔 수 있는 것 (storageClassName, capacity, path, node 이름 등) → <code>values.yaml</code>로 변수화</p></li></ul>
</div>

### 2.2.2. `values.yaml` 작성

```yaml
# values.yaml
global:
  replicas: 1
  containerName: app
  volumeName: k8s-local-volume
  storageClassName: k8s-storageclass # 여기부터 pv/pvc 
  reclaimPolicy: Delete
  accessModes: ReadWriteOnce
  
deploy:
  - name: static-deploy1
    containerImage: busybox
    command: ['sh', '-c', 'echo "Platform as a service!" > /mnt/k8s-1.log && sleep 3600']
    mountPath: /mnt
    claimName: k8s-pvc1
    
  - name: static-deploy2
    containerImage: busybox
    command: ["/bin/sh", "-c"]
    mountPath: /mnt
    claimName: k8s-pvc2
    args:
        - while true; do
            date >> /mnt/k8s-2.log;
            sleep 10;
          done
          
  - name: static-deploy3
    containerImage: nginx
    mountPath: /var/log/nginx
    claimName: k8s-pvc3
    
volumes: 
  - pvName: k8s-pv1
    claimName: k8s-pvc1
    storage: 1G
    path: /data/volumes/pv1
    nodeName: anhyunji494-worker1
    
  - pvName: k8s-pv2
    claimName: k8s-pvc2
    storage: 2G
    path: /data/volumes/pv2
    nodeName: anhyunji494-worker2
    
  - pvName: k8s-pv3
    claimName: k8s-pvc3
    storage: 3G
    path: /data/volumes/pv3
    nodeName: anhyunji494-worker3
```

# 
