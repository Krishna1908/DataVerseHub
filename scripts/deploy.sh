#!/bin/bash

# MDM Platform Deployment Script
set -e

echo "🚀 Starting MDM Platform Deployment"

# Configuration
ENVIRONMENT=${1:-production}
NAMESPACE="mdm-platform"
REGISTRY=${REGISTRY:-your-registry.com}
IMAGE_TAG=${IMAGE_TAG:-latest}

echo "Environment: $ENVIRONMENT"
echo "Namespace: $NAMESPACE"

# Function to check if kubectl is available
check_kubectl() {
    if ! command -v kubectl &> /dev/null; then
        echo "❌ kubectl is not installed. Please install kubectl first."
        exit 1
    fi
    echo "✅ kubectl is available"
}

# Function to check if docker is available
check_docker() {
    if ! command -v docker &> /dev/null; then
        echo "❌ Docker is not installed. Please install Docker first."
        exit 1
    fi
    echo "✅ Docker is available"
}

# Function to build and push Docker image
build_and_push() {
    
    echo "🔨 Building Docker image..."
    docker build -t mdm-platform:$IMAGE_TAG .
    
    if [ "$ENVIRONMENT" != "local" ]; then
        echo "📤 Pushing to registry $REGISTRY..."
        docker tag mdm-platform:$IMAGE_TAG $REGISTRY/mdm-platform:$IMAGE_TAG
        docker push $REGISTRY/mdm-platform:$IMAGE_TAG
        
        # Update image in Kubernetes manifest
        export IMAGE_NAME="$REGISTRY/mdm-platform:$IMAGE_TAG"
    else
        export IMAGE_NAME="mdm-platform:$IMAGE_TAG"
    fi
}

# Function to deploy to Kubernetes
deploy_k8s() {
    echo "🚀 Deploying to Kubernetes..."
    
    # Create namespace if it doesn't exist
    kubectl create namespace $NAMESPACE --dry-run=client -o yaml | kubectl apply -f -
    
    # Apply Kubernetes manifests
    kubectl apply -f k8s/configmap.yaml
    kubectl apply -f k8s/postgres-deployment.yaml
    
    # Apply app deployment with correct image reference
    sed "s|mdm-platform:latest|${IMAGE_NAME:-mdm-platform:latest}|g" k8s/mdm-app-deployment.yaml | kubectl apply -f -
    
    echo "⏳ Waiting for deployments to be ready..."
    kubectl rollout status deployment/postgres -n $NAMESPACE --timeout=300s
    kubectl rollout status deployment/mdm-app -n $NAMESPACE --timeout=300s
    
    echo "✅ Deployments are ready!"
    
    # Show service information
    kubectl get services -n $NAMESPACE
}

# Function for local development with docker-compose
deploy_local() {
    echo "🏠 Starting local development environment..."
    
    # Build the application
    docker-compose build
    
    # Start services
    docker-compose up -d
    
    echo "⏳ Waiting for services to be ready..."
    sleep 10
    
    # Check health
    echo "🔍 Checking application health..."
    until curl -f http://localhost:5000/api/health; do
        echo "Waiting for application to be ready..."
        sleep 5
    done
    
    echo "✅ Local environment is ready!"
    echo "🌐 Application available at: http://localhost:5000"
    
    # Show logs
    docker-compose logs -f
}

# Main deployment logic
case $ENVIRONMENT in
    "local")
        check_docker
        deploy_local
        ;;
    "production"|"staging")
        check_kubectl
        check_docker
        build_and_push
        deploy_k8s
        ;;
    *)
        echo "❌ Unknown environment: $ENVIRONMENT"
        echo "Available environments: local, staging, production"
        exit 1
        ;;
esac

echo "🎉 Deployment completed successfully!"