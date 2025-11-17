// Fake News Detection System - Frontend JavaScript
class FakeNewsApp {
    constructor() {
        this.apiBase = '/api';
        this.currentTab = 'dashboard';
        this.charts = {};
        this.init();
    }

    async init() {
        this.setupEventListeners();
        await this.loadDashboard();
        this.checkHealth();
    }

    setupEventListeners() {
        // Tab navigation
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.dataset.tab;
                this.switchTab(tab);
            });
        });

        // Refresh button
        document.getElementById('refreshBtn').addEventListener('click', () => {
            this.refreshCurrentTab();
        });

        // Source filters
        document.getElementById('sourceCountryFilter').addEventListener('change', () => {
            this.loadSources();
        });

        document.getElementById('sourceSortBy').addEventListener('change', () => {
            this.loadSources();
        });

        // Article filters
        document.getElementById('articleSearch').addEventListener('input', 
            this.debounce(() => this.loadArticles(), 500)
        );

        document.getElementById('flaggedOnlyFilter').addEventListener('change', () => {
            this.loadArticles();
        });
    }

    switchTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active', 'border-blue-600', 'text-blue-600');
            btn.classList.add('border-transparent', 'text-gray-500');
        });

        const activeBtn = document.querySelector(`[data-tab="${tabName}"]`);
        activeBtn.classList.add('active', 'border-blue-600', 'text-blue-600');
        activeBtn.classList.remove('border-transparent', 'text-gray-500');

        // Hide all tab contents
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.add('hidden');
        });

        // Show selected tab
        document.getElementById(tabName).classList.remove('hidden');
        this.currentTab = tabName;

        // Load tab data
        switch(tabName) {
            case 'dashboard':
                this.loadDashboard();
                break;
            case 'sources':
                this.loadSources();
                break;
            case 'articles':
                this.loadArticles();
                break;
            case 'analytics':
                this.loadAnalytics();
                break;
        }
    }

    async refreshCurrentTab() {
        const refreshBtn = document.getElementById('refreshBtn');
        const icon = refreshBtn.querySelector('i');
        
        icon.classList.add('loading');
        
        try {
            switch(this.currentTab) {
                case 'dashboard':
                    await this.loadDashboard();
                    break;
                case 'sources':
                    await this.loadSources();
                    break;
                case 'articles':
                    await this.loadArticles();
                    break;
                case 'analytics':
                    await this.loadAnalytics();
                    break;
            }
        } finally {
            icon.classList.remove('loading');
        }
    }

    async loadDashboard() {
        try {
            // Load statistics
            const stats = await this.apiCall('/dashboard/stats');
            this.updateStatistics(stats.statistics);

            // Load credibility distribution
            const distribution = await this.apiCall('/dashboard/credibility-distribution');
            this.createCredibilityChart(distribution.distribution);

            // Load activity data
            const activity = await this.apiCall('/dashboard/activity');
            this.createActivityChart(activity.activity);

            // Load top sources
            const topCredible = await this.apiCall('/sources/credibility/top?limit=10');
            const leastCredible = await this.apiCall('/sources/credibility/bottom?limit=10');
            
            this.renderTopSources(topCredible.sources, 'topCredibleSources');
            this.renderTopSources(leastCredible.sources, 'leastCredibleSources');

        } catch (error) {
            console.error('Error loading dashboard:', error);
            this.showError('Failed to load dashboard data');
        }
    }

    updateStatistics(stats) {
        document.getElementById('totalSources').textContent = stats.total_sources.toLocaleString();
        document.getElementById('totalArticles').textContent = stats.total_articles.toLocaleString();
        document.getElementById('flaggedArticles').textContent = stats.flagged_articles.toLocaleString();
        document.getElementById('avgCredibility').textContent = stats.avg_credibility;
    }

    createCredibilityChart(data) {
        const ctx = document.getElementById('credibilityChart').getContext('2d');
        
        if (this.charts.credibility) {
            this.charts.credibility.destroy();
        }

        this.charts.credibility = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: data.map(item => item.credibility_tier),
                datasets: [{
                    data: data.map(item => item.source_count),
                    backgroundColor: [
                        '#10B981', '#3B82F6', '#F59E0B', '#EF4444', '#7C2D12'
                    ]
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom'
                    }
                }
            }
        });
    }

    createActivityChart(data) {
        const ctx = document.getElementById('activityChart').getContext('2d');
        
        if (this.charts.activity) {
            this.charts.activity.destroy();
        }

        const labels = data.map(item => new Date(item.activity_date).toLocaleDateString());
        
        this.charts.activity = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels.reverse(),
                datasets: [{
                    label: 'Articles',
                    data: data.reverse().map(item => item.articles_published),
                    borderColor: '#3B82F6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    tension: 0.1
                }, {
                    label: 'Reports',
                    data: data.map(item => item.reports_submitted),
                    borderColor: '#EF4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    tension: 0.1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true
                    }
                }
            }
        });
    }

    renderTopSources(sources, containerId) {
        const container = document.getElementById(containerId);
        
        if (sources.length === 0) {
            container.innerHTML = '<div class="text-center text-gray-500">No data available</div>';
            return;
        }

        container.innerHTML = sources.map((source, index) => `
            <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div class="flex items-center">
                    <span class="w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold mr-3">
                        ${index + 1}
                    </span>
                    <div>
                        <div class="font-medium">${source.name}</div>
                        <div class="text-sm text-gray-600">${source.domain}</div>
                    </div>
                </div>
                <div class="text-right">
                    <div class="font-bold ${source.credibility_score >= 0.7 ? 'text-green-600' : source.credibility_score >= 0.4 ? 'text-yellow-600' : 'text-red-600'}">
                        ${source.credibility_score.toFixed(3)}
                    </div>
                    <div class="text-xs text-gray-600">${source.total_articles} articles</div>
                </div>
            </div>
        `).join('');
    }

    async loadSources() {
        const country = document.getElementById('sourceCountryFilter').value;
        const sortBy = document.getElementById('sourceSortBy').value;
        
        try {
            const params = new URLSearchParams({
                sortBy,
                sortOrder: 'desc',
                limit: 50
            });

            if (country) params.append('country', country);

            const data = await this.apiCall(`/sources?${params}`);
            this.renderSourcesTable(data.sources);

            // Load countries for filter
            const countries = await this.apiCall('/sources/countries/list');
            this.populateCountryFilter(countries.countries);

        } catch (error) {
            console.error('Error loading sources:', error);
            this.showError('Failed to load sources');
        }
    }

    populateCountryFilter(countries) {
        const select = document.getElementById('sourceCountryFilter');
        const currentValue = select.value;
        
        select.innerHTML = '<option value="">All Countries</option>';
        
        countries.forEach(country => {
            const option = document.createElement('option');
            option.value = country.country;
            option.textContent = `${country.country} (${country.source_count})`;
            select.appendChild(option);
        });
        
        select.value = currentValue;
    }

    renderSourcesTable(sources) {
        const container = document.getElementById('sourcesTable');
        
        if (sources.length === 0) {
            container.innerHTML = '<div class="text-center text-gray-500 py-8">No sources found</div>';
            return;
        }

        container.innerHTML = `
            <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Source</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Country</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Credibility</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Articles</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Flagged</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Leaning</th>
                    </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                    ${sources.map(source => `
                        <tr class="hover:bg-gray-50">
                            <td class="px-6 py-4 whitespace-nowrap">
                                <div>
                                    <div class="text-sm font-medium text-gray-900">${source.name}</div>
                                    <div class="text-sm text-gray-500">${source.domain}</div>
                                </div>
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                ${source.country || 'Unknown'}
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap">
                                <span class="inline-flex px-2 py-1 text-xs font-semibold rounded-full ${this.getCredibilityBadgeClass(source.credibility_score)}">
                                    ${source.credibility_score.toFixed(3)}
                                </span>
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                ${source.total_articles}
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                ${source.flagged_articles} (${((source.flagged_articles / source.total_articles) * 100 || 0).toFixed(1)}%)
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                <span class="capitalize">${source.declared_leaning || 'Unknown'}</span>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    async loadArticles() {
        const search = document.getElementById('articleSearch').value;
        const flaggedOnly = document.getElementById('flaggedOnlyFilter').checked;

        try {
            const params = new URLSearchParams({
                limit: 50
            });

            if (search) params.append('search', search);
            if (flaggedOnly) params.append('flagged', 'true');

            const data = await this.apiCall(`/articles?${params}`);
            this.renderArticlesTable(data.articles);

        } catch (error) {
            console.error('Error loading articles:', error);
            this.showError('Failed to load articles');
        }
    }

    renderArticlesTable(articles) {
        const container = document.getElementById('articlesTable');
        
        if (articles.length === 0) {
            container.innerHTML = '<div class="text-center text-gray-500 py-8">No articles found</div>';
            return;
        }

        container.innerHTML = `
            <table class="min-w-full divide-y divide-gray-200">
                <thead class="bg-gray-50">
                    <tr>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Article</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Source</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Published</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                        <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Reports</th>
                    </tr>
                </thead>
                <tbody class="bg-white divide-y divide-gray-200">
                    ${articles.map(article => `
                        <tr class="hover:bg-gray-50">
                            <td class="px-6 py-4">
                                <div class="max-w-md">
                                    <div class="text-sm font-medium text-gray-900 truncate">${article.title}</div>
                                    <a href="${article.url}" target="_blank" class="text-sm text-blue-600 hover:underline truncate block">
                                        ${article.url}
                                    </a>
                                </div>
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap">
                                <div class="text-sm text-gray-900">${article.source_name}</div>
                                <div class="text-xs text-gray-500">${article.source_domain}</div>
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                ${new Date(article.published_at).toLocaleDateString()}
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap">
                                ${article.is_flagged 
                                    ? '<span class="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">Flagged</span>'
                                    : '<span class="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">Clean</span>'
                                }
                            </td>
                            <td class="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                ${article.report_count} reports, ${article.verification_count} verifications
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    async loadAnalytics() {
        try {
            const mlFlags = await this.apiCall('/dashboard/ml-flag-analysis');
            const countries = await this.apiCall('/dashboard/country-analysis');
            
            this.renderMLFlagAnalysis(mlFlags.ml_flag_analysis);
            this.renderCountryAnalysis(countries.country_analysis);

        } catch (error) {
            console.error('Error loading analytics:', error);
            this.showError('Failed to load analytics');
        }
    }

    renderMLFlagAnalysis(data) {
        const container = document.getElementById('mlFlagAnalysis');
        
        container.innerHTML = `
            <div class="space-y-4">
                ${data.map(flag => `
                    <div class="border rounded-lg p-4">
                        <div class="flex justify-between items-center">
                            <h4 class="font-medium capitalize">${flag.flag_type.replace('_', ' ')}</h4>
                            <span class="text-lg font-bold">${flag.effectiveness_percentage}%</span>
                        </div>
                        <div class="mt-2 text-sm text-gray-600">
                            ${flag.total_flags} flags, avg score: ${flag.avg_score}
                        </div>
                        <div class="mt-2 bg-gray-200 rounded-full h-2">
                            <div class="bg-blue-600 h-2 rounded-full" style="width: ${flag.effectiveness_percentage}%"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    renderCountryAnalysis(data) {
        const container = document.getElementById('countryAnalysis');
        
        container.innerHTML = `
            <div class="space-y-3">
                ${data.slice(0, 10).map(country => `
                    <div class="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                        <div>
                            <div class="font-medium">${country.country}</div>
                            <div class="text-sm text-gray-600">${country.total_sources} sources</div>
                        </div>
                        <div class="text-right">
                            <div class="font-bold ${country.avg_credibility >= 0.7 ? 'text-green-600' : country.avg_credibility >= 0.4 ? 'text-yellow-600' : 'text-red-600'}">
                                ${country.avg_credibility}
                            </div>
                            <div class="text-xs text-gray-600">${country.high_credibility_sources} high credibility</div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    getCredibilityBadgeClass(score) {
        if (score >= 0.8) return 'bg-green-100 text-green-800';
        if (score >= 0.6) return 'bg-blue-100 text-blue-800';
        if (score >= 0.4) return 'bg-yellow-100 text-yellow-800';
        return 'bg-red-100 text-red-800';
    }

    async apiCall(endpoint) {
        const response = await fetch(this.apiBase + endpoint);
        if (!response.ok) {
            throw new Error(`API call failed: ${response.statusText}`);
        }
        return response.json();
    }

    async checkHealth() {
        try {
            const health = await this.apiCall('/health');
            const statusElement = document.getElementById('connectionStatus');
            const indicator = statusElement.querySelector('div');
            const text = statusElement.querySelector('span');
            
            if (health.status === 'healthy') {
                indicator.className = 'w-3 h-3 bg-green-500 rounded-full mr-2';
                text.textContent = 'Connected';
            } else {
                indicator.className = 'w-3 h-3 bg-red-500 rounded-full mr-2';
                text.textContent = 'Database Error';
            }
        } catch (error) {
            console.error('Health check failed:', error);
            const statusElement = document.getElementById('connectionStatus');
            const indicator = statusElement.querySelector('div');
            const text = statusElement.querySelector('span');
            indicator.className = 'w-3 h-3 bg-red-500 rounded-full mr-2';
            text.textContent = 'Disconnected';
        }
    }

    showError(message) {
        // Create a simple toast notification
        const toast = document.createElement('div');
        toast.className = 'fixed top-4 right-4 bg-red-600 text-white px-6 py-3 rounded-lg shadow-lg z-50';
        toast.innerHTML = `
            <div class="flex items-center">
                <i class="fas fa-exclamation-triangle mr-2"></i>
                <span>${message}</span>
            </div>
        `;
        
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 5000);
    }

    debounce(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new FakeNewsApp();
});